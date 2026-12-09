import { z } from "zod";
import { readCollection, writeCollection } from "../../core/format/collection";
import { newId } from "../../core/model/ids";
import { STRUCTURE_ENTRY } from "../../editor/scenes/sequences";
import { ACTS, type Act, type TentPeg } from "./tentPegs";

// A structure template is an ordered list of beats (tent pegs). A story uses
// one at a time. There are three sources:
// - the mentor's: every peg sheet in the mentor's glossary file, named after
//   its sheet, such as "12 Pegs" and "10 Pegs". Never part of the app's code.
// - built in: a plain three act outline, in generic words anyone uses.
// - the writer's own: beats they make for this story, saved in the script.
// The writer's notes for a beat are linked by the beat's name, so switching
// between templates keeps the notes of beats that share a name.

export type StructureTemplate = {
  readonly name: string;
  readonly source: "mentor" | "builtin" | "own";
  readonly pegs: readonly TentPeg[];
};

export const THREE_ACT = "Three act";
export const MY_OWN = "My own";

/** Spreads beats evenly in order. Their place on the timeline is only a drawing aid. */
function spread(beats: readonly { name: string; act: Act; meaning: string }[]): TentPeg[] {
  return beats.map((b, i) => ({
    ...b,
    position: beats.length <= 1 ? 0 : Math.round((i / (beats.length - 1)) * 100),
    terms: [],
  }));
}

// Generic outline words, not the mentor's material.
const THREE_ACT_BEATS: readonly { name: string; act: Act; meaning: string }[] = [
  { name: "Opening", act: "1", meaning: "Where we meet the world and the main character as they are." },
  { name: "Inciting Incident", act: "1", meaning: "The event that sets the story in motion." },
  { name: "End of Act 1", act: "1", meaning: "The main character commits to the story's journey." },
  { name: "Midpoint", act: "2A", meaning: "A turn in the middle that changes the direction or the stakes." },
  { name: "End of Act 2", act: "2B", meaning: "The lowest point, or the turn that leads into the final act." },
  { name: "Climax", act: "3", meaning: "The final confrontation, where the main question is answered." },
  { name: "Resolution", act: "3", meaning: "The world after the climax." },
];

export const THREE_ACT_TEMPLATE: StructureTemplate = { name: THREE_ACT, source: "builtin", pegs: spread(THREE_ACT_BEATS) };

// ---- The story's choice, and the writer's own beats, saved with the script ----

export type OwnBeat = {
  readonly id: string;
  readonly name: string;
  readonly act: Act;
  /** The writer's own short explanation of the beat. */
  readonly note: string;
};

export type StructureChoice = {
  readonly id: string;
  readonly kind: "structureChoice";
  /** The chosen template's name. Null means the default. */
  readonly template: string | null;
  readonly own: readonly OwnBeat[];
  readonly createdAt: string;
  readonly updatedAt: string;
};

const ownBeatSchema = z.looseObject({
  id: z.string().min(1),
  name: z.string(),
  act: z.enum(ACTS),
  note: z.string().default(""),
});

const choiceSchema = z.looseObject({
  id: z.string().min(1),
  kind: z.literal("structureChoice"),
  template: z.string().nullable(),
  own: z.array(ownBeatSchema).default([]),
  createdAt: z.string(),
  updatedAt: z.string(),
});

/** The story's choice. A story that never chose has none, and uses the default. */
export function readStructureChoice(entries: ReadonlyMap<string, unknown>): StructureChoice | null {
  return readCollection(entries, STRUCTURE_ENTRY, choiceSchema).items[0] ?? null;
}

/** Sequences, peg notes and anything else in the file are kept. */
export function writeStructureChoice(entries: ReadonlyMap<string, unknown>, choice: StructureChoice): Map<string, unknown> {
  return writeCollection(entries, STRUCTURE_ENTRY, choiceSchema, [choice]);
}

export function emptyChoice(now: string): StructureChoice {
  return { id: newId(), kind: "structureChoice", template: null, own: [], createdAt: now, updatedAt: now };
}

/** The writer's own beats as a template, or null when they have made none. */
export function ownTemplate(own: readonly OwnBeat[]): StructureTemplate | null {
  const beats = own.filter((b) => b.name.trim() !== "");
  return beats.length > 0 ? { name: MY_OWN, source: "own", pegs: spread(beats.map((b) => ({ ...b, meaning: b.note }))) } : null;
}

/** Every template on offer: the mentor's in the file's order, then three act. */
export function templatesOnOffer(mentor: readonly StructureTemplate[]): StructureTemplate[] {
  const names = new Set<string>();
  return [...mentor, THREE_ACT_TEMPLATE].filter((t) => {
    // A sheet that borrows a built-in name, or repeats one, is skipped.
    const key = t.name.trim().toLocaleLowerCase();
    if (names.has(key) || key === MY_OWN.toLocaleLowerCase()) return false;
    names.add(key);
    return true;
  });
}

/**
 * The template a story uses. "My own" when chosen; else the chosen one when
 * it is on offer; else the mentor's first, or three act when there is no
 * mentor file. missing names a chosen template this browser does not have.
 */
export function activeTemplate(
  offered: readonly StructureTemplate[],
  choice: StructureChoice | null,
): { template: StructureTemplate; missing: string | null } {
  const wanted = choice?.template ?? null;
  if (wanted === MY_OWN) {
    return { template: ownTemplate(choice?.own ?? []) ?? { name: MY_OWN, source: "own", pegs: [] }, missing: null };
  }
  const fallback = offered[0] ?? THREE_ACT_TEMPLATE;
  if (wanted === null) return { template: fallback, missing: null };
  const found = offered.find((t) => t.name.trim().toLocaleLowerCase() === wanted.trim().toLocaleLowerCase());
  return found ? { template: found, missing: null } : { template: fallback, missing: wanted };
}

export function chooseTemplate(choice: StructureChoice | null, name: string, now: string): StructureChoice {
  return { ...(choice ?? emptyChoice(now)), template: name, updatedAt: now };
}

/** Starts the writer's own beats as a copy of a template, or empty. Notes start empty: they are the writer's words. */
export function startOwn(choice: StructureChoice | null, from: StructureTemplate | null, now: string): StructureChoice {
  const own = (from?.pegs ?? []).map((p) => ({ id: newId(), name: p.name, act: p.act, note: "" }));
  return { ...(choice ?? emptyChoice(now)), template: MY_OWN, own, updatedAt: now };
}

export type BeatChange =
  | { type: "add"; name: string; act: Act }
  | { type: "rename"; id: string; name: string }
  | { type: "act"; id: string; act: Act }
  | { type: "note"; id: string; note: string }
  | { type: "move"; id: string; by: -1 | 1 }
  | { type: "remove"; id: string };

/**
 * Changes the writer's own beats. When a beat is renamed, the old name is
 * returned too, so the caller can carry the beat's outline and scene across.
 */
export function changeOwnBeats(
  choice: StructureChoice,
  change: BeatChange,
  now: string,
): { choice: StructureChoice; renamed: { from: string; to: string } | null } {
  let own = [...choice.own];
  let renamed: { from: string; to: string } | null = null;
  const at = "id" in change ? own.findIndex((b) => b.id === change.id) : -1;
  switch (change.type) {
    case "add": {
      // A new beat goes after the last beat of its act, so acts stay together.
      const lastInAct = own.map((b) => ACTS.indexOf(b.act) <= ACTS.indexOf(change.act)).lastIndexOf(true);
      own.splice(lastInAct + 1, 0, { id: newId(), name: change.name, act: change.act, note: "" });
      break;
    }
    case "rename":
      if (at === -1) break;
      renamed = { from: own[at]!.name, to: change.name };
      own[at] = { ...own[at]!, name: change.name };
      break;
    case "act":
      if (at !== -1) own[at] = { ...own[at]!, act: change.act };
      break;
    case "note":
      if (at !== -1) own[at] = { ...own[at]!, note: change.note };
      break;
    case "move": {
      const to = at + change.by;
      if (at === -1 || to < 0 || to >= own.length) break;
      [own[at], own[to]] = [own[to]!, own[at]!];
      break;
    }
    case "remove":
      own = own.filter((b) => b.id !== change.id);
      break;
  }
  return { choice: { ...choice, own, updatedAt: now }, renamed };
}

/** A beat's explanation: the writer's own note, else what a loaded template says about a beat of that name. */
export function explanationFor(peg: TentPeg, offered: readonly StructureTemplate[]): { meaning: string; terms: readonly string[] } {
  if (peg.meaning.trim()) return { meaning: peg.meaning, terms: peg.terms };
  const key = peg.name.trim().toLocaleLowerCase();
  for (const t of offered) {
    const same = t.pegs.find((p) => p.name.trim().toLocaleLowerCase() === key);
    if (same) return { meaning: same.meaning, terms: same.terms };
  }
  return { meaning: "", terms: [] };
}
