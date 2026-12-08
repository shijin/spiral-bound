import { z } from "zod";
import { readCollection, writeCollection } from "../../core/format/collection";
import { newId } from "../../core/model/ids";
import { CARD_COLORS, type CardColor } from "./sceneMeta";
import type { SceneCard } from "./sceneList";

// A sequence is a named run of scenes, such as "The escape from the jetty".
// It starts at one scene and runs until the next sequence starts, so it
// always follows the script, even after scenes are moved or added.
// Stored in story/structure.json, which Phase 4 shares for acts and beats:
// every item says what kind it is, and kinds this version does not know are
// kept untouched.

export const STRUCTURE_ENTRY = "story/structure.json";

export type Sequence = {
  readonly id: string;
  readonly kind: "sequence";
  readonly name: string;
  /** The heading id of the scene it starts at. */
  readonly startSceneId: string;
  readonly color?: CardColor | null;
  readonly createdAt: string;
  readonly updatedAt: string;
};

const sequenceSchema = z.looseObject({
  id: z.string().min(1),
  kind: z.literal("sequence"),
  name: z.string(),
  startSceneId: z.string().min(1),
  color: z.enum(CARD_COLORS).nullable().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export function readSequences(entries: ReadonlyMap<string, unknown>): Sequence[] {
  return readCollection(entries, STRUCTURE_ENTRY, sequenceSchema).items;
}

export function writeSequences(entries: ReadonlyMap<string, unknown>, sequences: readonly Sequence[]): Map<string, unknown> {
  return writeCollection(entries, STRUCTURE_ENTRY, sequenceSchema, sequences);
}

/** Starts a sequence at a scene. A scene can only start one sequence. */
export function startSequence(sequences: readonly Sequence[], sceneId: string, name: string, now: string): Sequence[] {
  if (sequences.some((s) => s.startSceneId === sceneId)) return [...sequences];
  return [
    ...sequences,
    { id: newId(), kind: "sequence", name, startSceneId: sceneId, color: null, createdAt: now, updatedAt: now },
  ];
}

export function changeSequence(
  sequences: readonly Sequence[],
  id: string,
  change: { name?: string; color?: CardColor | null },
  now: string,
): Sequence[] {
  return sequences.map((s) => (s.id === id ? { ...s, ...change, updatedAt: now } : s));
}

/** Removes the grouping only. The scenes stay where they are. */
export function removeSequence(sequences: readonly Sequence[], id: string): Sequence[] {
  return sequences.filter((s) => s.id !== id);
}

export type SceneGroup = {
  /** Null for scenes before the first sequence. */
  readonly sequence: Sequence | null;
  readonly cards: readonly SceneCard[];
};

/**
 * Splits the scene cards into runs, one per sequence, in script order.
 * A sequence whose first scene was deleted is not shown, but stays in the file.
 */
export function groupScenes(cards: readonly SceneCard[], sequences: readonly Sequence[]): SceneGroup[] {
  const startsAt = new Map<string, Sequence>();
  for (const s of sequences) if (!startsAt.has(s.startSceneId)) startsAt.set(s.startSceneId, s);
  const groups: { sequence: Sequence | null; cards: SceneCard[] }[] = [];
  for (const card of cards) {
    const starting = startsAt.get(card.id);
    if (starting || groups.length === 0) groups.push({ sequence: starting ?? null, cards: [] });
    groups.at(-1)!.cards.push(card);
  }
  return groups;
}
