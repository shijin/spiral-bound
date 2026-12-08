import { z } from "zod";
import { cueName } from "../../editor/autocomplete/suggest";
import { newId, type Id } from "../../core/model/ids";
import { elementText, type ScreenplayElement } from "../../core/model/screenplay";

// Character profiles live in story/characters.json inside the project file,
// in the shared collection shape { items: [...] }. The script itself never
// stores them: a profile is matched to the script by its name.

export const CHARACTERS_ENTRY = "story/characters.json";

export const CHARACTER_ROLES = ["protagonist", "antagonist", "supporting", "satellite"] as const;
export type CharacterRole = (typeof CHARACTER_ROLES)[number];

export type Character = {
  readonly id: Id;
  readonly name: string;
  readonly role?: CharacterRole | null;
  /** The writer's notes, one per profile field, keyed by CharacterField.key. */
  readonly fields: Readonly<Record<string, string>>;
  readonly createdAt: string;
  readonly updatedAt: string;
};

export type CharacterField = {
  readonly key: string;
  readonly label: string;
  /** A short prompt shown in the empty box. */
  readonly hint: string;
  /** The glossary term that explains this field, when there is one. */
  readonly term?: string;
};

export type CharacterFieldGroup = { readonly title: string; readonly fields: readonly CharacterField[] };

// The profile is built from this one list, so a field can be added, renamed
// or moved without touching the screen code. Keys are stored in the file:
// never change an existing key, only its label.
export const CHARACTER_FIELD_GROUPS: readonly CharacterFieldGroup[] = [
  {
    title: "Wound, Want, Worldview",
    fields: [
      { key: "wound", label: "Wound", hint: "The past hurt that shapes how they behave now", term: "Wound" },
      { key: "want", label: "Want", hint: "What they desire", term: "Want" },
      { key: "worldview", label: "Worldview", hint: "Their beliefs, principles and assumptions" },
    ],
  },
  {
    title: "Who they are",
    fields: [
      { key: "age", label: "Age", hint: "How old they are, or seem" },
      { key: "background", label: "Background", hint: "Where they come from, family, work, place" },
      { key: "personality", label: "Personality", hint: "How they come across to others" },
      { key: "purpose", label: "Narrative purpose", hint: "Why the story needs them" },
    ],
  },
  {
    title: "Inner life",
    fields: [
      { key: "motivations", label: "Motivations", hint: "What drives them to act" },
      { key: "strengths", label: "Strengths", hint: "What they are good at" },
      {
        key: "weaknesses",
        label: "Weaknesses and flaw",
        hint: "The chink in the armour",
        term: "Achilees Heel (OR Fatal Flaw OR Hamartia)",
      },
      { key: "fears", label: "Fears", hint: "What they are afraid of" },
      { key: "secrets", label: "Secrets", hint: "What they hide, and from whom" },
      { key: "emotionalHistory", label: "Emotional history", hint: "Loves, losses, turning points" },
    ],
  },
  {
    title: "Conflict and arc",
    fields: [
      { key: "internalConflict", label: "Internal conflict", hint: "The struggle inside them" },
      { key: "externalConflict", label: "External conflict", hint: "Who or what stands in their way" },
      { key: "arc", label: "Arc", hint: "How they change from the first page to the last", term: "Inner Journey" },
      { key: "relationships", label: "Relationships", hint: "The people who matter to them, and how" },
    ],
  },
];

const characterSchema = z.looseObject({
  id: z.string().min(1),
  name: z.string(),
  role: z.enum(CHARACTER_ROLES).nullable().optional(),
  fields: z.record(z.string(), z.string()).default({}),
  createdAt: z.string(),
  updatedAt: z.string(),
});
const collectionSchema = z.looseObject({ items: z.array(z.unknown()) });

export type CharacterRead = {
  readonly characters: Character[];
  /** Items that could not be read. They are kept and written back unchanged. */
  readonly unreadable: unknown[];
};

/** Reads the profiles kept in a project. A missing entry means none yet. */
export function readCharacters(entries: ReadonlyMap<string, unknown>): CharacterRead {
  const raw = entries.get(CHARACTERS_ENTRY);
  if (raw === undefined) return { characters: [], unreadable: [] };
  const collection = collectionSchema.safeParse(raw);
  if (!collection.success) return { characters: [], unreadable: [raw] };
  const characters: Character[] = [];
  const unreadable: unknown[] = [];
  for (const item of collection.data.items) {
    const parsed = characterSchema.safeParse(item);
    if (parsed.success) characters.push(parsed.data);
    else unreadable.push(item);
  }
  return { characters, unreadable };
}

/** A copy of the entries with the profiles replaced. Unreadable items stay. */
export function writeCharacters(
  entries: ReadonlyMap<string, unknown>,
  characters: readonly Character[],
): Map<string, unknown> {
  const { unreadable } = readCharacters(entries);
  const next = new Map(entries);
  const existing = entries.get(CHARACTERS_ENTRY);
  // A whole entry we cannot read is moved aside rather than overwritten.
  if (existing !== undefined && !collectionSchema.safeParse(existing).success) {
    next.set("recovered/characters-unreadable.json", existing);
    next.set(CHARACTERS_ENTRY, { items: [...characters] });
    return next;
  }
  next.set(CHARACTERS_ENTRY, { items: [...characters, ...unreadable] });
  return next;
}

/** The key that matches a profile to cues: "Meera (V.O.)" and "MEERA" agree. */
export function nameKey(name: string): string {
  return cueName(name);
}

export function makeCharacter(name: string, now: string): Character {
  return { id: newId(), name: name.trim(), role: null, fields: {}, createdAt: now, updatedAt: now };
}

export type CharacterChange = {
  readonly name?: string;
  readonly role?: CharacterRole | null;
  readonly field?: { readonly key: string; readonly value: string };
};

export function changeCharacter(
  characters: readonly Character[],
  id: Id,
  change: CharacterChange,
  now: string,
): Character[] {
  return characters.map((c) => {
    if (c.id !== id) return c;
    const fields = change.field ? { ...c.fields, [change.field.key]: change.field.value } : c.fields;
    return {
      ...c,
      ...(change.name !== undefined ? { name: change.name } : {}),
      ...(change.role !== undefined ? { role: change.role } : {}),
      fields,
      updatedAt: now,
    };
  });
}

/** How a character appears in the script, worked out from the cues. */
export type CastMember = {
  readonly key: string;
  /** The name as first written in the script. */
  readonly name: string;
  /** Scenes they speak in. Lines before the first scene heading count as one scene. */
  readonly scenes: number;
  /** Number of times they speak. */
  readonly speeches: number;
  /** The first scene they speak in, counted from 1. 0 if before any heading. */
  readonly firstScene: number;
};

/** Everyone with a cue in the script, most scenes first. */
export function castFromScript(elements: readonly ScreenplayElement[]): CastMember[] {
  const found = new Map<string, { name: string; scenes: Set<number>; speeches: number; firstScene: number }>();
  let scene = 0;
  for (const element of elements) {
    if (element.type === "sceneHeading") scene += 1;
    if (element.type !== "character") continue;
    const text = elementText(element);
    const key = nameKey(text);
    if (!key) continue;
    let entry = found.get(key);
    if (!entry) {
      entry = { name: key, scenes: new Set(), speeches: 0, firstScene: scene };
      found.set(key, entry);
    }
    entry.scenes.add(scene);
    entry.speeches += 1;
  }
  return [...found.entries()]
    .map(([key, e]) => ({ key, name: e.name, scenes: e.scenes.size, speeches: e.speeches, firstScene: e.firstScene }))
    .sort((a, b) => b.scenes - a.scenes || b.speeches - a.speeches || a.name.localeCompare(b.name));
}

/** True when a profile has nothing written in it yet. */
export function isBlank(character: Character): boolean {
  return !character.role && Object.values(character.fields).every((v) => !v.trim());
}
