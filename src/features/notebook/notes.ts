import { z } from "zod";
import { readCollection, writeCollection } from "../../core/format/collection";
import { newId } from "../../core/model/ids";

// The writer's notebook: research, ideas, fragments and learnings, kept in
// notes/notes.json inside the project. Each note can be about the whole
// story or about one character, scene or sequence.

export const NOTES_ENTRY = "notes/notes.json";

export const NOTE_KINDS = [
  "general",
  "research",
  "scene-idea",
  "character-idea",
  "dialogue",
  "alternative",
  "removed-scene",
  "unused-idea",
  "exercise",
  "learning",
] as const;
export type NoteKind = (typeof NOTE_KINDS)[number];

export const NOTE_KIND_LABELS: Record<NoteKind, string> = {
  general: "General",
  research: "Research",
  "scene-idea": "Scene idea",
  "character-idea": "Character idea",
  dialogue: "Dialogue fragment",
  alternative: "Alternative version",
  "removed-scene": "Removed scene",
  "unused-idea": "Unused idea",
  exercise: "Exercise",
  learning: "Personal learning",
};

export type NoteTarget = { readonly kind: "story" } | { readonly kind: "character" | "scene" | "sequence"; readonly id: string };

export type Note = {
  readonly id: string;
  readonly title: string;
  readonly body: string;
  readonly kind: NoteKind;
  readonly about: NoteTarget;
  readonly createdAt: string;
  readonly updatedAt: string;
};

const noteSchema = z.looseObject({
  id: z.string().min(1),
  title: z.string(),
  body: z.string(),
  kind: z.enum(NOTE_KINDS),
  about: z.union([
    z.looseObject({ kind: z.literal("story") }),
    z.looseObject({ kind: z.enum(["character", "scene", "sequence"]), id: z.string().min(1) }),
  ]),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export function readNotes(entries: ReadonlyMap<string, unknown>): Note[] {
  return readCollection(entries, NOTES_ENTRY, noteSchema).items;
}

export function writeNotes(entries: ReadonlyMap<string, unknown>, notes: readonly Note[]): Map<string, unknown> {
  return writeCollection(entries, NOTES_ENTRY, noteSchema, notes);
}

export function makeNote(about: NoteTarget, now: string, kind: NoteKind = "general"): Note {
  return { id: newId(), title: "", body: "", kind, about, createdAt: now, updatedAt: now };
}

export type NoteChange = { title?: string; body?: string; kind?: NoteKind; about?: NoteTarget };

export function changeNote(notes: readonly Note[], id: string, change: NoteChange, now: string): Note[] {
  return notes.map((n) => (n.id === id ? { ...n, ...change, updatedAt: now } : n));
}

export function sameTarget(a: NoteTarget, b: NoteTarget): boolean {
  return a.kind === b.kind && (a.kind === "story" || (b.kind !== "story" && a.id === b.id));
}

/** A key for a target, for select boxes: "story" or "scene:<id>". */
export function targetKey(t: NoteTarget): string {
  return t.kind === "story" ? "story" : `${t.kind}:${t.id}`;
}

export function targetFromKey(key: string): NoteTarget {
  const [kind, ...rest] = key.split(":");
  const id = rest.join(":");
  if ((kind === "character" || kind === "scene" || kind === "sequence") && id) return { kind, id };
  return { kind: "story" };
}

export type NoteFilter = { readonly query: string; readonly kind: NoteKind | null; readonly about: NoteTarget | null };

/** Newest first, narrowed by words, kind and what the note is about. */
export function filterNotes(notes: readonly Note[], filter: NoteFilter): Note[] {
  const q = filter.query.trim().toLocaleLowerCase();
  return notes
    .filter((n) => !filter.kind || n.kind === filter.kind)
    .filter((n) => !filter.about || sameTarget(n.about, filter.about))
    .filter((n) => !q || `${n.title}\n${n.body}`.toLocaleLowerCase().includes(q))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

/** The note's title, or its first line when it has no title. */
export function noteHeading(note: Note): string {
  return note.title.trim() || note.body.trim().split("\n")[0]?.slice(0, 80) || "Untitled note";
}
