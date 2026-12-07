import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { newId } from "../../core/model/ids";
import { makeSampleContents } from "../../core/testing/sampleProject";
import { openDatabase, type SpiralDatabase } from "./db";
import {
  JOURNAL_LIMIT,
  hasUnsavedChanges,
  listJournal,
  listRecentProjects,
  loadWorkingCopy,
  markSavedToFile,
  saveWorkingCopy,
  touchRecentProject,
} from "./workingCopy";

const at = (second: number) => new Date(Date.UTC(2026, 11, 7, 9, 0, second)).toISOString();

let db: SpiralDatabase;
beforeEach(() => {
  db = openDatabase(`test-${newId()}`);
});
afterEach(async () => {
  await db.delete();
});

describe("working copy", () => {
  it("saves and loads a project exactly", async () => {
    const contents = makeSampleContents();
    expect((await saveWorkingCopy(db, contents, at(1))).ok).toBe(true);
    const loaded = await loadWorkingCopy(db, contents.project.id);
    expect(loaded.ok).toBe(true);
    if (!loaded.ok || !loaded.value) throw new Error("not loaded");
    expect(loaded.value.contents).toEqual(contents);
    expect(loaded.value.savedToFileAt).toBeNull();
    expect(hasUnsavedChanges(loaded.value)).toBe(true);
  });

  it("knows when changes have not yet reached the file", async () => {
    const contents = makeSampleContents();
    await saveWorkingCopy(db, contents, at(1));
    await markSavedToFile(db, contents.project.id, at(2));
    let loaded = await loadWorkingCopy(db, contents.project.id);
    if (!loaded.ok || !loaded.value) throw new Error("not loaded");
    expect(hasUnsavedChanges(loaded.value)).toBe(false);

    await saveWorkingCopy(db, contents, at(3));
    loaded = await loadWorkingCopy(db, contents.project.id);
    if (!loaded.ok || !loaded.value) throw new Error("not loaded");
    expect(loaded.value.savedToFileAt).toBe(at(2));
    expect(hasUnsavedChanges(loaded.value)).toBe(true);
  });

  it("returns null for a project it has never seen", async () => {
    expect(await loadWorkingCopy(db, newId())).toEqual({ ok: true, value: null });
  });
});

describe("crash journal", () => {
  it("keeps only the most recent entries, oldest first", async () => {
    const contents = makeSampleContents();
    for (let i = 0; i < JOURNAL_LIMIT + 5; i++) await saveWorkingCopy(db, contents, at(i));
    const journal = await listJournal(db, contents.project.id);
    if (!journal.ok) throw new Error("journal failed");
    expect(journal.value).toHaveLength(JOURNAL_LIMIT);
    expect(journal.value[0]?.savedAt).toBe(at(5));
    expect(journal.value.at(-1)?.savedAt).toBe(at(JOURNAL_LIMIT + 4));
  });

  it("keeps each project's journal separate", async () => {
    const first = makeSampleContents("First");
    const second = makeSampleContents("Second");
    await saveWorkingCopy(db, first, at(1));
    await saveWorkingCopy(db, second, at(2));
    await saveWorkingCopy(db, second, at(3));
    const journal = await listJournal(db, first.project.id);
    expect(journal.ok && journal.value.length).toBe(1);
  });
});

describe("recent projects", () => {
  it("lists the most recently opened first", async () => {
    await touchRecentProject(db, { projectId: "a", title: "Older" }, at(1));
    await touchRecentProject(db, { projectId: "b", title: "Newer" }, at(2));
    const recent = await listRecentProjects(db);
    expect(recent.ok && recent.value.map((p) => p.title)).toEqual(["Newer", "Older"]);
  });
});