import { describe, expect, it } from "vitest";
import { readProjectFile } from "../format/read";
import { writeProjectFile, type ProjectContents } from "../format/write";
import { makeSampleContents } from "../testing/sampleProject";
import {
  AUTO_CHECKPOINT_MS,
  addCheckpoint,
  dueForAutoCheckpoint,
  listRevisions,
  mergeRevisions,
  renameRevision,
  restoreRevision,
} from "./revisions";

const at = (minutes: number) => new Date(Date.UTC(2026, 11, 7, 9, minutes)).toISOString();

function withAction(contents: ProjectContents, text: string): ProjectContents {
  const elements = [...contents.screenplay.elements, { id: crypto.randomUUID(), type: "action" as const, content: [{ text }] }];
  return { ...contents, screenplay: { ...contents.screenplay, elements } };
}

describe("checkpoints", () => {
  it("keeps a copy of the screenplay", async () => {
    const start = makeSampleContents();
    const next = await addCheckpoint(start, { kind: "save", now: at(0) });
    const [revision] = listRevisions(next);
    expect(revision).toMatchObject({ kind: "save", createdAt: at(0), name: null, parentId: null, pageCount: 1 });
    expect(next.revisionSnapshots.get(revision!.id)).toEqual(start.screenplay);
  });

  it("skips an automatic checkpoint when nothing changed", async () => {
    const once = await addCheckpoint(makeSampleContents(), { kind: "auto", now: at(0) });
    const twice = await addCheckpoint(once, { kind: "auto", now: at(20) });
    expect(twice).toBe(once);
  });

  it("always adds a named draft, and links each revision to the one before", async () => {
    const once = await addCheckpoint(makeSampleContents(), { kind: "save", now: at(0) });
    const named = await addCheckpoint(once, { kind: "named", name: "  Mentor draft ", now: at(1) });
    const [newest, oldest] = listRevisions(named);
    expect(newest).toMatchObject({ kind: "named", name: "Mentor draft", parentId: oldest!.id });
  });

  it("is due for an automatic checkpoint after ten minutes", async () => {
    const start = makeSampleContents();
    expect(dueForAutoCheckpoint(start, at(0))).toBe(true);
    const once = await addCheckpoint(start, { kind: "auto", now: at(0) });
    expect(dueForAutoCheckpoint(once, at(9))).toBe(false);
    expect(dueForAutoCheckpoint(once, new Date(Date.parse(at(0)) + AUTO_CHECKPOINT_MS).toISOString())).toBe(true);
  });

  it("never removes old checkpoints", async () => {
    let contents = makeSampleContents();
    for (let i = 0; i < 60; i++) contents = await addCheckpoint(withAction(contents, `Line ${i}`), { kind: "auto", now: at(i) });
    expect(listRevisions(contents)).toHaveLength(60);
    expect(contents.revisionSnapshots.size).toBe(60);
  });
});

describe("restore", () => {
  it("brings back the earlier script and keeps the current one as a revision", async () => {
    const first = await addCheckpoint(makeSampleContents(), { kind: "named", name: "First", now: at(0) });
    const firstId = listRevisions(first)[0]!.id;
    const edited = withAction(first, "A line written later.");

    const restored = await restoreRevision(edited, firstId, at(5));
    if (!restored.ok) throw new Error("restore failed");
    expect(restored.value.screenplay).toEqual(first.screenplay);

    const [kept] = listRevisions(restored.value);
    expect(kept).toMatchObject({ kind: "restore", createdAt: at(5) });
    expect(restored.value.revisionSnapshots.get(kept!.id)).toEqual(edited.screenplay);
    // Nothing was deleted.
    expect(listRevisions(restored.value)).toHaveLength(2);
  });

  it("refuses a revision that does not exist", async () => {
    expect(await restoreRevision(makeSampleContents(), "nope", at(0))).toEqual({
      ok: false,
      error: { kind: "missing-revision" },
    });
  });
});

describe("names", () => {
  it("renames and clears a name", async () => {
    const once = await addCheckpoint(makeSampleContents(), { kind: "save", now: at(0) });
    const id = listRevisions(once)[0]!.id;
    expect(listRevisions(renameRevision(once, id, "Table read"))[0]!.name).toBe("Table read");
    expect(listRevisions(renameRevision(once, id, "  "))[0]!.name).toBeNull();
  });
});

describe("in the project file", () => {
  it("revisions survive saving and opening", async () => {
    let contents = await addCheckpoint(makeSampleContents(), { kind: "named", name: "First", now: at(0) });
    contents = await addCheckpoint(withAction(contents, "More."), { kind: "save", now: at(1) });
    const bytes = await writeProjectFile(contents, {
      savedAt: at(2),
      appVersion: "0.1.0",
      createdBy: { app: "Spiral Bound", appVersion: "0.1.0" },
    });
    const read = await readProjectFile(bytes);
    if (!read.ok) throw new Error("did not open");
    expect(read.value.problems).toEqual([]);
    expect(listRevisions(read.value.contents)).toEqual(listRevisions(contents));
    expect(read.value.contents.revisionSnapshots).toEqual(contents.revisionSnapshots);
  });
});

describe("merging", () => {
  it("keeps both an automatic checkpoint and a named draft taken at the same time", async () => {
    const start = makeSampleContents();
    const auto = await addCheckpoint(start, { kind: "auto", now: at(1) });
    const named = await addCheckpoint(start, { kind: "named", name: "Table read", now: at(1) });
    const merged = { ...start, ...mergeRevisions(named, auto) };
    expect(listRevisions(merged).map((r) => r.kind).sort()).toEqual(["auto", "named"]);
    expect(merged.revisionSnapshots.size).toBe(2);
  });

  it("takes the incoming copy of a revision in both, so a rename sticks", async () => {
    const saved = await addCheckpoint(makeSampleContents(), { kind: "save", now: at(0) });
    const id = listRevisions(saved)[0]!.id;
    const renamed = renameRevision(saved, id, "Mentor draft");
    const merged = mergeRevisions(saved, renamed);
    expect(merged.revisionIndex.revisions).toHaveLength(1);
    expect(merged.revisionIndex.revisions[0]?.name).toBe("Mentor draft");
  });
});
