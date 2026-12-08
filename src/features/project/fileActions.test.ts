import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { newId } from "../../core/model/ids";
import { ok } from "../../core/result";
import { makeSampleContents } from "../../core/testing/sampleProject";
import type { FileTarget } from "../../platform/files/files";
import { recallFileTarget } from "../../platform/files/handles";
import type { ProjectContents } from "../../core/format/write";
import { openDatabase, type SpiralDatabase, type WorkingCopy } from "../../platform/storage/db";
import { hasUnsavedChanges, loadWorkingCopy } from "../../platform/storage/workingCopy";
import {
  BROWSER_COPY_DRAFT,
  THIS_APP,
  browserHasNewerWork,
  fileErrorMessage,
  keepBrowserWorkAsDraft,
  readOpenedBytes,
  saveContentsToFile,
  storeOpenedProject,
  suggestedFileName,
  type WriteBytes,
} from "./fileActions";

const now = "2026-12-07T10:00:00.000Z";
const fakeHandle = { kind: "file", name: "The Last Ferry.spiral" } as unknown as FileSystemFileHandle;
const handleTarget: FileTarget = { kind: "handle", handle: fakeHandle, name: "The Last Ferry.spiral" };

// Stands in for the disk: keeps whatever was written.
function memoryDisk() {
  const written: Uint8Array[] = [];
  const write: WriteBytes = (_target, bytes) => {
    written.push(bytes);
    return Promise.resolve(ok(undefined));
  };
  return { written, write };
}

let db: SpiralDatabase;
beforeEach(() => {
  db = openDatabase(`test-${newId()}`);
});
afterEach(async () => {
  await db.delete();
});

describe("suggestedFileName", () => {
  it("uses the title page title", () => {
    expect(suggestedFileName(makeSampleContents("Night Crossing"))).toBe("Night Crossing");
  });

  it("removes characters Windows does not allow", () => {
    expect(suggestedFileName(makeSampleContents('What? A "Ferry": Part 1/2'))).toBe("What- A -Ferry- Part 1-2");
  });

  it("falls back to Untitled", () => {
    const base = makeSampleContents("");
    expect(suggestedFileName({ ...base, project: { ...base.project, title: " " } })).toBe("Untitled");
  });
});

describe("saving to a file", () => {
  it("writes a file that opens again with the same script", async () => {
    const disk = memoryDisk();
    const contents = makeSampleContents();
    const saved = await saveContentsToFile(db, disk.write, contents, handleTarget, THIS_APP, now);
    expect(saved.ok).toBe(true);
    expect(disk.written).toHaveLength(1);

    const opened = await readOpenedBytes(disk.written[0]!);
    expect(opened.ok && opened.value.contents.screenplay).toEqual(contents.screenplay);
    expect(opened.ok && opened.value.problems).toEqual([]);
  });

  it("marks the browser copy as saved and remembers the file", async () => {
    const disk = memoryDisk();
    const contents = makeSampleContents();
    await saveContentsToFile(db, disk.write, contents, handleTarget, THIS_APP, now);

    const copy = await loadWorkingCopy(db, contents.project.id);
    expect(copy.ok && copy.value && hasUnsavedChanges(copy.value)).toBe(false);
    const recalled = await recallFileTarget(db, contents.project.id);
    expect(recalled.ok && recalled.value?.name).toBe("The Last Ferry.spiral");
  });

  it("keeps the project title in step with the title page", async () => {
    const disk = memoryDisk();
    const base = makeSampleContents("Old name");
    const contents = { ...base, screenplay: { ...base.screenplay, titlePage: { title: "New name", authors: [] } } };
    const saved = await saveContentsToFile(db, disk.write, contents, handleTarget, THIS_APP, now);
    expect(saved.ok && saved.value.project).toMatchObject({ title: "New name", updatedAt: now });
  });

  it("does not mark anything saved when the write fails", async () => {
    const contents = makeSampleContents();
    const failing: WriteBytes = () => Promise.resolve({ ok: false, error: { kind: "permission-denied" } });
    const saved = await saveContentsToFile(db, failing, contents, handleTarget, THIS_APP, now);
    expect(saved).toEqual({ ok: false, error: { kind: "permission-denied" } });
    expect(await loadWorkingCopy(db, contents.project.id)).toEqual({ ok: true, value: null });
  });

  it("does not remember a download as a file to save to", async () => {
    const disk = memoryDisk();
    const contents = makeSampleContents();
    await saveContentsToFile(db, disk.write, contents, { kind: "download", name: "x.spiral" }, THIS_APP, now);
    expect(await recallFileTarget(db, contents.project.id)).toEqual({ ok: true, value: null });
  });
});

describe("opening a file", () => {
  it("refuses a file that is not a project", async () => {
    const opened = await readOpenedBytes(new TextEncoder().encode("hello"));
    expect(opened.ok).toBe(false);
    if (!opened.ok) expect(fileErrorMessage(opened.error)).toMatch(/damaged/);
  });

  it("stores an opened file in the browser as already saved", async () => {
    const disk = memoryDisk();
    const contents = makeSampleContents();
    await saveContentsToFile(db, disk.write, contents, handleTarget, THIS_APP, now);
    const other = openDatabase(`test-${newId()}`);
    try {
      const opened = await readOpenedBytes(disk.written[0]!);
      if (!opened.ok) throw new Error("did not open");
      expect(await storeOpenedProject(other, opened.value, handleTarget, now)).toEqual({ ok: true, value: undefined });
      const copy = await loadWorkingCopy(other, contents.project.id);
      expect(copy.ok && copy.value && hasUnsavedChanges(copy.value)).toBe(false);
    } finally {
      await other.delete();
    }
  });
});

describe("opening a file older than the browser's work", () => {
  const later = "2026-12-07T11:00:00.000Z";

  async function openedAt(savedAt: string) {
    const disk = memoryDisk();
    await saveContentsToFile(db, disk.write, makeSampleContents(), handleTarget, THIS_APP, savedAt);
    const opened = await readOpenedBytes(disk.written[0]!);
    if (!opened.ok) throw new Error("did not open");
    return opened.value;
  }

  function browserCopy(contents: ProjectContents, updatedAt: string): WorkingCopy {
    return { projectId: contents.project.id, contents, updatedAt, savedToFileAt: now };
  }

  function edited(contents: ProjectContents): ProjectContents {
    const [first, ...rest] = contents.screenplay.elements;
    if (!first) throw new Error("empty sample");
    const changed = { ...first, content: [{ text: "Newer words." }] };
    return { ...contents, screenplay: { ...contents.screenplay, elements: [changed, ...rest] } };
  }

  it("asks when the browser's copy is newer and different", async () => {
    const opened = await openedAt(now);
    expect(await browserHasNewerWork(browserCopy(edited(opened.contents), later), opened)).toBe(true);
  });

  it("does not ask when the browser's copy is the same, older, absent or another script", async () => {
    const opened = await openedAt(now);
    expect(await browserHasNewerWork(browserCopy(opened.contents, later), opened)).toBe(false);
    expect(await browserHasNewerWork(browserCopy(edited(opened.contents), "2026-12-07T09:00:00.000Z"), opened)).toBe(false);
    expect(await browserHasNewerWork(null, opened)).toBe(false);
    const other = edited(makeSampleContents());
    expect(await browserHasNewerWork(browserCopy(other, later), opened)).toBe(false);
  });

  it("keeps the browser's work as a draft when the file is used", async () => {
    const opened = await openedAt(now);
    const newer = edited(opened.contents).screenplay;
    const kept = await keepBrowserWorkAsDraft(opened.contents, newer, later);
    expect(kept.screenplay).toEqual(opened.contents.screenplay);
    const draft = kept.revisionIndex.revisions.at(-1);
    expect(draft).toMatchObject({ kind: "recovered", name: BROWSER_COPY_DRAFT, createdAt: later });
    expect(kept.revisionSnapshots.get(draft?.id ?? "")).toEqual(newer);
  });
});

describe("fileErrorMessage", () => {
  it("says nothing when the writer cancelled", () => {
    expect(fileErrorMessage({ kind: "cancelled" })).toBeNull();
  });

  it("explains a newer file in plain words", () => {
    expect(fileErrorMessage({ kind: "newer-version", formatVersion: 2 })).toMatch(/newer version/);
  });
});
