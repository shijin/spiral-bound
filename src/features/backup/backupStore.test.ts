import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { newId } from "../../core/model/ids";
import { makeSampleContents } from "../../core/testing/sampleProject";
import { ok } from "../../core/result";
import { openDatabase, type SpiralDatabase } from "../../platform/storage/db";
import { listRecentProjects, loadWorkingCopy, saveWorkingCopy } from "../../platform/storage/workingCopy";
import { BROWSER_COPY_DRAFT } from "../project/fileActions";
import { allStories, copyChangedStories, loadBackupState, restoreStories, storyFiles } from "./backupStore";
import type { FolderCopy } from "../../platform/storage/db";

const at = (minute: number) => new Date(Date.UTC(2026, 11, 9, 9, minute)).toISOString();

let db: SpiralDatabase;
beforeEach(() => {
  db = openDatabase(`test-${newId()}`);
});
afterEach(async () => {
  await db.delete();
});

function fakeFolder() {
  const files = new Map<string, Uint8Array>();
  return {
    files,
    write: (name: string, bytes: Uint8Array) => {
      files.set(name, bytes);
      return Promise.resolve(ok(undefined));
    },
    remove: (name: string) => {
      files.delete(name);
      return Promise.resolve();
    },
  };
}

describe("backup store", () => {
  it("starts a backup record the first time", async () => {
    const first = await loadBackupState(db, at(1));
    const again = await loadBackupState(db, at(5));
    expect(first.ok && again.ok && again.value.firstSeenAt).toBe(at(1));
  });

  it("copies only stories that changed, and follows a rename", async () => {
    const ferry = makeSampleContents("Ferry");
    await saveWorkingCopy(db, ferry, at(1));
    await saveWorkingCopy(db, makeSampleContents("Night"), at(1));
    const folder = fakeFolder();
    const stories = async () => {
      const all = await allStories(db);
      if (!all.ok) throw new Error("no stories");
      return all.value;
    };

    const first = await copyChangedStories(await stories(), {}, folder);
    expect(first.written).toBe(2);
    expect([...folder.files.keys()].sort()).toEqual(["Ferry.spiral", "Night.spiral"]);

    const nothing = await copyChangedStories(await stories(), first.copies, folder);
    expect(nothing.written).toBe(0);

    const renamed = { ...ferry, screenplay: { ...ferry.screenplay, titlePage: { ...ferry.screenplay.titlePage, title: "Last Ferry" } } };
    await saveWorkingCopy(db, renamed, at(2));
    const after = await copyChangedStories(await stories(), first.copies, folder);
    expect(after.written).toBe(1);
    expect([...folder.files.keys()].sort()).toEqual(["Last Ferry.spiral", "Night.spiral"]);
    expect((after.copies[ferry.project.id] as FolderCopy).updatedAt).toBe(at(2));
  });

  it("restores missing stories, keeps newer work, and keeps the browser version as a draft when the backup is newer", async () => {
    const ferry = makeSampleContents("Ferry");
    const night = makeSampleContents("Night");
    const dawn = makeSampleContents("Dawn");
    await saveWorkingCopy(db, ferry, at(1));
    await saveWorkingCopy(db, night, at(1));
    await saveWorkingCopy(db, dawn, at(1));
    const listed = await allStories(db);
    if (!listed.ok) throw new Error("no stories");
    const files = await storyFiles(listed.value);

    // A fresh browser: Ferry and Dawn gone, Night changed later than the backup.
    await db.workingCopies.delete(ferry.project.id);
    const nightLater = { ...night, screenplay: { ...night.screenplay, elements: night.screenplay.elements.slice(0, 1) } };
    await saveWorkingCopy(db, nightLater, at(30));
    // Dawn was changed here before the backup was taken, so the backup is newer.
    await saveWorkingCopy(db, { ...dawn, screenplay: { ...dawn.screenplay, elements: [] } }, "2026-12-09T08:00:00.000Z");

    const counts = await restoreStories(db, files, null, at(40));
    expect(counts).toEqual({ added: 1, updated: 1, kept: 1, skipped: [] });

    const back = await loadWorkingCopy(db, ferry.project.id);
    expect(back.ok && back.value?.contents.screenplay).toEqual(ferry.screenplay);
    const kept = await loadWorkingCopy(db, night.project.id);
    expect(kept.ok && kept.value?.contents.screenplay).toEqual(nightLater.screenplay);
    const updated = await loadWorkingCopy(db, dawn.project.id);
    if (!updated.ok || !updated.value) throw new Error("no dawn");
    expect(updated.value.contents.screenplay.elements).toHaveLength(2);
    expect(updated.value.contents.revisionIndex.revisions.map((r) => r.name)).toContain(BROWSER_COPY_DRAFT);

    const recent = await listRecentProjects(db);
    expect(recent.ok && recent.value.map((r) => r.title).sort()).toEqual(["Dawn", "Ferry"]);
  });

  it("never changes the open story", async () => {
    const ferry = makeSampleContents("Ferry");
    await saveWorkingCopy(db, ferry, at(1));
    const listed = await allStories(db);
    if (!listed.ok) throw new Error("no stories");
    const files = await storyFiles(listed.value);
    await saveWorkingCopy(db, { ...ferry, screenplay: { ...ferry.screenplay, elements: [] } }, "2026-12-09T08:00:00.000Z");
    const counts = await restoreStories(db, files, ferry.project.id, at(40));
    expect(counts.skipped[0]).toContain("it is open now");
  });

  it("names a story that cannot be read", async () => {
    const counts = await restoreStories(db, [{ name: "Broken.spiral", bytes: new Uint8Array([1, 2]) }], null, at(1));
    expect(counts.skipped).toEqual(["Broken.spiral (damaged or not a story)"]);
  });
});
