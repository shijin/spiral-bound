import { describe, expect, it } from "vitest";
import {
  NOTES_ENTRY,
  changeNote,
  filterNotes,
  makeNote,
  noteHeading,
  readNotes,
  targetFromKey,
  targetKey,
  writeNotes,
} from "./notes";

const T1 = "2026-12-08T06:00:00.000Z";
const T2 = "2026-12-08T07:00:00.000Z";

describe("notes", () => {
  it("round trip and keep notes this version cannot read", () => {
    const odd = { id: "x", kind: "voice-memo" };
    const entries = new Map<string, unknown>([[NOTES_ENTRY, { items: [odd] }]]);
    const note = { ...makeNote({ kind: "scene", id: "s1" }, T1), title: "Ferry research" };
    const written = writeNotes(entries, [...readNotes(entries), note]);
    expect(readNotes(written)).toEqual([note]);
    expect((written.get(NOTES_ENTRY) as { items: unknown[] }).items).toContainEqual(odd);
  });

  it("change one note and its time", () => {
    const a = makeNote({ kind: "story" }, T1);
    const b = makeNote({ kind: "story" }, T1);
    const next = changeNote([a, b], a.id, { body: "Idea", kind: "unused-idea" }, T2);
    expect(next[0]).toMatchObject({ body: "Idea", kind: "unused-idea", updatedAt: T2 });
    expect(next[1]).toBe(b);
  });

  it("filter by words, kind and target, newest first", () => {
    const a = { ...makeNote({ kind: "character", id: "c1" }, T1), body: "Her fear of water" };
    const b = { ...makeNote({ kind: "story" }, T2), title: "Water imagery", kind: "research" as const };
    const c = { ...makeNote({ kind: "scene", id: "s1" }, T2), title: "Cut line" };
    const notes = [a, b, c];
    expect(filterNotes(notes, { query: "WATER", kind: null, about: null }).map((n) => n.id)).toEqual([b.id, a.id]);
    expect(filterNotes(notes, { query: "", kind: "research", about: null })).toEqual([b]);
    expect(filterNotes(notes, { query: "", kind: null, about: { kind: "character", id: "c1" } })).toEqual([a]);
  });

  it("targets go to keys and back", () => {
    expect(targetFromKey(targetKey({ kind: "sequence", id: "q:1" }))).toEqual({ kind: "sequence", id: "q:1" });
    expect(targetFromKey("story")).toEqual({ kind: "story" });
    expect(targetFromKey("nonsense")).toEqual({ kind: "story" });
  });

  it("a note without a title is named by its first line", () => {
    expect(noteHeading({ ...makeNote({ kind: "story" }, T1), body: "First line\nsecond" })).toBe("First line");
    expect(noteHeading(makeNote({ kind: "story" }, T1))).toBe("Untitled note");
  });
});
