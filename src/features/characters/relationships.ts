import { z } from "zod";
import { readCollection, writeCollection } from "../../core/format/collection";
import { newId } from "../../core/model/ids";
import { nameKey, type CastMember, type Character } from "./characters";

// How two characters stand with each other, and how that changes. The writer
// fills it in; the app only keeps it and shows it in story order.
// Characters are named by their name key (as in Momentum), so a relationship
// follows a character whether or not they have a profile yet.

export const RELATIONSHIPS_ENTRY = "story/relationships.json";

/** The kinds the brief names. A writer can add their own words as well. */
export const RELATIONSHIP_TYPES = ["bond", "conflict", "secret", "dependency", "loyalty", "betrayal"] as const;

export const RELATIONSHIP_LABELS: Record<(typeof RELATIONSHIP_TYPES)[number], string> = {
  bond: "Bond",
  conflict: "Conflict",
  secret: "Secret",
  dependency: "Dependency",
  loyalty: "Loyalty",
  betrayal: "Betrayal",
};

/** A change in the relationship, pinned to the scene where it happens. */
export type RelationshipTurn = {
  readonly id: string;
  readonly sceneId: string | null;
  readonly text: string;
};

export type Relationship = {
  readonly id: string;
  /** Name keys of the two characters. */
  readonly a: string;
  readonly b: string;
  /** Known type keys, or the writer's own words. */
  readonly types: readonly string[];
  /** What is between them. */
  readonly between: string;
  /** What one hides from the other. */
  readonly hidden: string;
  readonly turns: readonly RelationshipTurn[];
  readonly createdAt: string;
  readonly updatedAt: string;
};

const turnSchema = z.looseObject({ id: z.string().min(1), sceneId: z.string().min(1).nullable(), text: z.string() });

const relationshipSchema = z.looseObject({
  id: z.string().min(1),
  a: z.string().min(1),
  b: z.string().min(1),
  types: z.array(z.string()).default([]),
  between: z.string().default(""),
  hidden: z.string().default(""),
  turns: z.array(turnSchema).default([]),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export function readRelationships(entries: ReadonlyMap<string, unknown>): Relationship[] {
  return readCollection(entries, RELATIONSHIPS_ENTRY, relationshipSchema).items;
}

export function writeRelationships(entries: ReadonlyMap<string, unknown>, items: readonly Relationship[]): Map<string, unknown> {
  return writeCollection(entries, RELATIONSHIPS_ENTRY, relationshipSchema, items);
}

/** True when the relationship is between these two, in either order. */
export function isPair(r: Relationship, a: string, b: string): boolean {
  return (r.a === a && r.b === b) || (r.a === b && r.b === a);
}

/**
 * Adds a relationship between two characters. A pair has one relationship,
 * so adding it again returns the list as it was, with the existing one's id.
 */
export function addRelationship(
  items: readonly Relationship[],
  a: string,
  b: string,
  now: string,
): { items: Relationship[]; id: string | null } {
  if (!a || !b || a === b) return { items: [...items], id: null };
  const existing = items.find((r) => isPair(r, a, b));
  if (existing) return { items: [...items], id: existing.id };
  const made: Relationship = { id: newId(), a, b, types: [], between: "", hidden: "", turns: [], createdAt: now, updatedAt: now };
  return { items: [...items, made], id: made.id };
}

export type RelationshipChange =
  | { type: "toggleType"; value: string }
  | { type: "between"; text: string }
  | { type: "hidden"; text: string }
  | { type: "addTurn" }
  | { type: "turn"; turnId: string; sceneId?: string | null; text?: string }
  | { type: "removeTurn"; turnId: string };

function sameWord(a: string, b: string): boolean {
  return a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase();
}

export function changeRelationship(
  items: readonly Relationship[],
  id: string,
  change: RelationshipChange,
  now: string,
): Relationship[] {
  return items.map((r) => {
    if (r.id !== id) return r;
    switch (change.type) {
      case "toggleType": {
        const word = change.value.trim();
        if (!word) return r;
        const has = r.types.some((t) => sameWord(t, word));
        return { ...r, types: has ? r.types.filter((t) => !sameWord(t, word)) : [...r.types, word], updatedAt: now };
      }
      case "between":
        return { ...r, between: change.text, updatedAt: now };
      case "hidden":
        return { ...r, hidden: change.text, updatedAt: now };
      case "addTurn":
        return { ...r, turns: [...r.turns, { id: newId(), sceneId: null, text: "" }], updatedAt: now };
      case "turn":
        return {
          ...r,
          turns: r.turns.map((t) =>
            t.id === change.turnId
              ? {
                  ...t,
                  ...(change.sceneId !== undefined ? { sceneId: change.sceneId } : {}),
                  ...(change.text !== undefined ? { text: change.text } : {}),
                }
              : t,
          ),
          updatedAt: now,
        };
      case "removeTurn":
        return { ...r, turns: r.turns.filter((t) => t.id !== change.turnId), updatedAt: now };
    }
  });
}

export function removeRelationship(items: readonly Relationship[], id: string): Relationship[] {
  return items.filter((r) => r.id !== id);
}

/**
 * The turns in story order: those pinned to a scene in the script's order,
 * then the rest in the order they were written. Turns pinned to a scene that
 * is gone count as not pinned.
 */
export function turnsInOrder(turns: readonly RelationshipTurn[], sceneOrder: readonly string[]): RelationshipTurn[] {
  const at = new Map(sceneOrder.map((id, i) => [id, i]));
  const pinned = turns.filter((t) => t.sceneId !== null && at.has(t.sceneId));
  const loose = turns.filter((t) => !pinned.includes(t));
  return [...pinned.sort((x, y) => at.get(x.sceneId!)! - at.get(y.sceneId!)!), ...loose];
}

/** How many relationships each character is in. */
export function relationshipCounts(items: readonly Relationship[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const r of items) {
    counts.set(r.a, (counts.get(r.a) ?? 0) + 1);
    counts.set(r.b, (counts.get(r.b) ?? 0) + 1);
  }
  return counts;
}

/** Someone who can be in a relationship: from the script's cues or a profile. */
export type Person = { readonly key: string; readonly name: string; readonly role: string | null };

/** Everyone in the story: the script's cast in its order, then profiles with no lines yet. */
export function peopleOf(cast: readonly CastMember[], characters: readonly Character[]): Person[] {
  const profile = new Map<string, Character>();
  for (const c of characters) {
    const key = nameKey(c.name);
    if (key && !profile.has(key)) profile.set(key, c);
  }
  const role = (c: Character | undefined) => (c?.role ? c.role[0]!.toUpperCase() + c.role.slice(1) : null);
  const people: Person[] = cast.map((m) => ({ key: m.key, name: profile.get(m.key)?.name || m.name, role: role(profile.get(m.key)) }));
  const seen = new Set(people.map((p) => p.key));
  for (const [key, c] of profile) {
    if (!seen.has(key)) people.push({ key, name: c.name, role: role(c) });
  }
  return people;
}
