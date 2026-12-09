import { z } from "zod";
import { readCollection, writeCollection } from "../../core/format/collection";
import { elementText, type ScreenplayElement } from "../../core/model/screenplay";
import { nameKey } from "../characters/characters";

// The Scene Lab: questions the writer answers about a scene. The app never
// answers them, never judges the answers and never asks for any of them.
// Kept in story/scene-lab.json, one item per scene, keyed by the scene
// heading's element id. A deleted scene's answers stay in the file.
//
// The questions are data, so a section or field can be added without
// touching the panel. Answers are stored by field key, and a key the app no
// longer asks about is kept as it was.

export const SCENE_LAB_ENTRY = "story/scene-lab.json";

export type LabChoice = { readonly value: string; readonly label: string };

export type LabField =
  | { readonly key: string; readonly kind: "text"; readonly label: string; readonly hint?: string }
  | { readonly key: string; readonly kind: "choice"; readonly label: string; readonly options: readonly LabChoice[] }
  /** A value the scene opens or closes on, with a plus or minus charge. */
  | { readonly key: string; readonly kind: "charge"; readonly label: string; readonly hint?: string };

export type LabSection = {
  readonly id: string;
  /**
   * "fields" asks the questions once for the scene. "momentum" asks them once
   * for each character in the scene, and stores them under the character.
   */
  readonly kind?: "fields" | "momentum";
  readonly title: string;
  /** One plain line under the title. */
  readonly intro?: string;
  /** Glossary terms that explain this section, the first one found is linked. */
  readonly terms: readonly string[];
  readonly fields: readonly LabField[];
};

const CLEAR: readonly LabChoice[] = [
  { value: "yes", label: "Yes" },
  { value: "partly", label: "Partly" },
  { value: "no", label: "Not yet" },
];

/** The letter on a section's badge comes from its place in the list. */
export function sectionLetter(index: number): string {
  return String.fromCharCode(65 + index);
}

export const LAB_SECTIONS: readonly LabSection[] = [
  {
    id: "acr",
    title: "Action · Conflict · Reversal",
    intro: "Not every scene needs all three.",
    terms: ["ACR", "Action", "Reversal"],
    fields: [
      { key: "acr.action", kind: "text", label: "Action", hint: "What is the character trying to do?" },
      { key: "acr.conflict", kind: "text", label: "Conflict", hint: "What pushes back?" },
      { key: "acr.reversal", kind: "text", label: "Reversal", hint: "What turns, and what new question opens?" },
    ],
  },
  {
    id: "momentum",
    kind: "momentum",
    title: "Character momentum",
    intro: "For each character in the scene.",
    terms: ["Momentum", "Wound", "Want"],
    fields: [
      { key: "carriesIn", kind: "text", label: "What do they carry in?", hint: "From earlier scenes, or offscreen" },
      { key: "expression", kind: "text", label: "How does it show?", hint: "In what they do and say" },
      { key: "collision", kind: "text", label: "What does it collide with?", hint: "Another character, the world, themselves" },
      { key: "change", kind: "text", label: "What has changed by the end?" },
      { key: "carriesOut", kind: "text", label: "What do they carry out?", hint: "Into the next scene" },
    ],
  },
  {
    id: "want",
    title: "Scene want",
    terms: ["Want", "Why Now?!"],
    fields: [
      { key: "want.who", kind: "text", label: "Whose want drives this scene?" },
      { key: "want.what", kind: "text", label: "What do they want here?" },
      { key: "want.why", kind: "text", label: "Why do they want it?" },
      { key: "want.whyNow", kind: "text", label: "Why now?" },
      { key: "want.blocker", kind: "text", label: "What stands in the way?" },
      { key: "want.clear", kind: "choice", label: "Will the audience understand the want?", options: CLEAR },
      { key: "want.pursued", kind: "choice", label: "Is it actively pursued?", options: CLEAR },
    ],
  },
  {
    id: "conflict",
    title: "Conflict or bickering?",
    terms: ["Conflict", "Increments Of Conflict"],
    fields: [
      { key: "conflict.cares", kind: "text", label: "Why does the audience care?" },
      { key: "conflict.stakes", kind: "text", label: "What is at stake?" },
      { key: "conflict.sides", kind: "text", label: "Can we understand both sides?" },
      { key: "conflict.relationship", kind: "text", label: "How does the relationship change?" },
    ],
  },
  {
    id: "elle",
    title: "Enter late, leave early",
    terms: ["ELLE"],
    fields: [
      { key: "elle.enter", kind: "text", label: "Where do we come in?", hint: "Could we come in later?" },
      { key: "elle.leave", kind: "text", label: "Where do we leave?", hint: "Could we leave sooner?" },
      {
        key: "elle.aftermath",
        kind: "text",
        label: "Is there feeling that needs room to land?",
        hint: "Moments worth keeping, even after the action ends",
      },
    ],
  },
  {
    id: "value",
    title: "Scene value",
    terms: ["High Value to Low value (vice versa)"],
    fields: [
      { key: "value.opens", kind: "charge", label: "Opens on", hint: "Trust, hope, safety…" },
      { key: "value.closes", kind: "charge", label: "Closes on", hint: "Suspicion, despair…" },
      { key: "value.expectation", kind: "text", label: "What did we expect, and what happened instead?" },
      { key: "value.relationship", kind: "text", label: "Which relationship shifts?" },
    ],
  },
];

/** A charge field stores its words here and its sign under the same key plus this. */
export const CHARGE_SUFFIX = ".charge";
export type Charge = "+" | "-" | "";

/** The three Ws, which a character can bring into play in a scene. */
export const MOMENTUM_WS = [
  { key: "wound", label: "Wound" },
  { key: "want", label: "Want" },
  { key: "worldview", label: "Worldview" },
] as const;
/** A W in play is stored as this key plus the W's key, with the value "1". */
export const ACTIVE_PREFIX = "active.";

export type Answers = Readonly<Record<string, string>>;

export type SceneLabEntry = {
  /** The scene heading's element id. */
  readonly id: string;
  readonly answers: Answers;
  /** Character momentum, by character name key (the name as a cue, in capitals). */
  readonly momentum?: Readonly<Record<string, Answers>>;
  /** Characters the writer added to the scene who have no lines in it. */
  readonly extraCast?: readonly string[];
  readonly updatedAt?: string;
};

const answersSchema = z.record(z.string(), z.string());
const entrySchema = z.looseObject({
  id: z.string().min(1),
  answers: answersSchema,
  momentum: z.record(z.string(), answersSchema).optional(),
  extraCast: z.array(z.string()).optional(),
  updatedAt: z.string().optional(),
});

function hasAny(answers: Answers | undefined): boolean {
  return Object.values(answers ?? {}).some((v) => v.trim() !== "");
}

function isEmpty(entry: SceneLabEntry): boolean {
  return (
    !hasAny(entry.answers) &&
    !Object.values(entry.momentum ?? {}).some(hasAny) &&
    (entry.extraCast ?? []).length === 0
  );
}

export function readSceneLab(entries: ReadonlyMap<string, unknown>): Map<string, SceneLabEntry> {
  const { items } = readCollection(entries, SCENE_LAB_ENTRY, entrySchema);
  return new Map(items.map((item) => [item.id, item]));
}

export function writeSceneLab(
  entries: ReadonlyMap<string, unknown>,
  lab: ReadonlyMap<string, SceneLabEntry>,
): Map<string, unknown> {
  // Scenes with nothing written are left out, to keep the file small.
  const kept = [...lab.values()].filter((e) => !isEmpty(e));
  return writeCollection(entries, SCENE_LAB_ENTRY, entrySchema, kept);
}

/** Sets one answer. An empty answer is removed. */
export function changeAnswer(
  lab: ReadonlyMap<string, SceneLabEntry>,
  sceneId: string,
  key: string,
  value: string,
  now: string,
): Map<string, SceneLabEntry> {
  const was = lab.get(sceneId)?.answers ?? {};
  const answers: Record<string, string> = { ...was };
  if (value.trim() === "") delete answers[key];
  else answers[key] = value;
  const next = new Map(lab);
  next.set(sceneId, { ...(lab.get(sceneId) ?? { id: sceneId }), answers, updatedAt: now });
  return next;
}

function setOrClear(answers: Answers, key: string, value: string): Record<string, string> {
  const next: Record<string, string> = { ...answers };
  if (value.trim() === "") delete next[key];
  else next[key] = value;
  return next;
}

/** Sets one of a character's momentum answers. An empty answer is removed. */
export function changeMomentum(
  lab: ReadonlyMap<string, SceneLabEntry>,
  sceneId: string,
  name: string,
  key: string,
  value: string,
  now: string,
): Map<string, SceneLabEntry> {
  const was = lab.get(sceneId) ?? { id: sceneId, answers: {} };
  const who = nameKey(name);
  const momentum = { ...was.momentum, [who]: setOrClear(was.momentum?.[who] ?? {}, key, value) };
  const next = new Map(lab);
  next.set(sceneId, { ...was, momentum, updatedAt: now });
  return next;
}

/**
 * Adds a character who has no lines to the scene, or takes them out again.
 * Taking someone out keeps what was written about them, which comes back if
 * they are added again.
 */
export function changeExtraCast(
  lab: ReadonlyMap<string, SceneLabEntry>,
  sceneId: string,
  name: string,
  present: boolean,
  now: string,
): Map<string, SceneLabEntry> {
  const was = lab.get(sceneId) ?? { id: sceneId, answers: {} };
  const who = nameKey(name);
  if (!who) return new Map(lab);
  const others = (was.extraCast ?? []).filter((n) => n !== who);
  const extraCast = present ? [...others, who] : others;
  const next = new Map(lab);
  next.set(sceneId, { ...was, extraCast, updatedAt: now });
  return next;
}

/**
 * The characters in a scene: those with a cue in it, in the order they first
 * speak, then those the writer added.
 */
export function castOfScene(
  elements: readonly ScreenplayElement[],
  sceneId: string,
  extraCast: readonly string[] = [],
): string[] {
  const start = elements.findIndex((e) => e.id === sceneId && e.type === "sceneHeading");
  const names: string[] = [];
  if (start !== -1) {
    for (let i = start + 1; i < elements.length; i++) {
      const element = elements[i]!;
      if (element.type === "sceneHeading") break;
      if (element.type !== "character") continue;
      const who = nameKey(elementText(element));
      if (who && !names.includes(who)) names.push(who);
    }
  }
  for (const who of extraCast) if (!names.includes(who)) names.push(who);
  return names;
}

function hasAnswer(answers: Readonly<Record<string, string>>, field: LabField): boolean {
  if (answers[field.key]?.trim()) return true;
  return field.kind === "charge" && Boolean(answers[field.key + CHARGE_SUFFIX]?.trim());
}

/** How many of a section's questions the writer has answered. For momentum, how many characters. */
export function sectionProgress(
  entry: SceneLabEntry | undefined,
  section: LabSection,
): { answered: number; total: number } {
  if (section.kind === "momentum") {
    const started = Object.values(entry?.momentum ?? {}).filter(hasAny).length;
    return { answered: started, total: started };
  }
  const answers = entry?.answers ?? {};
  return { answered: section.fields.filter((f) => hasAnswer(answers, f)).length, total: section.fields.length };
}

/** Sections the writer has started on, of all the sections. Only a count, never a score. */
export function sceneProgress(
  entry: SceneLabEntry | undefined,
  sections: readonly LabSection[] = LAB_SECTIONS,
): { started: readonly boolean[]; count: number; total: number } {
  const started = sections.map((s) => sectionProgress(entry, s).answered > 0);
  return { started, count: started.filter(Boolean).length, total: sections.length };
}
