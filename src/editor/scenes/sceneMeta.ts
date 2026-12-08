import { z } from "zod";
import { readCollection, writeCollection } from "../../core/format/collection";

// What the writer adds to a scene card: a synopsis and a colour. Kept in
// story/scenes.json, keyed by the scene heading's element id, so moving or
// renaming a scene keeps its card. A deleted scene's entry stays in the file.

export const SCENES_ENTRY = "story/scenes.json";

export const CARD_COLORS = ["red", "orange", "yellow", "green", "blue", "purple", "pink"] as const;
export type CardColor = (typeof CARD_COLORS)[number];

export type SceneMeta = {
  /** The scene heading's element id. */
  readonly id: string;
  readonly synopsis?: string;
  readonly color?: CardColor | null;
};

const sceneMetaSchema = z.looseObject({
  id: z.string().min(1),
  synopsis: z.string().optional(),
  color: z.enum(CARD_COLORS).nullable().optional(),
});

export function readSceneMeta(entries: ReadonlyMap<string, unknown>): Map<string, SceneMeta> {
  const { items } = readCollection(entries, SCENES_ENTRY, sceneMetaSchema);
  return new Map(items.map((m) => [m.id, m]));
}

export function writeSceneMeta(
  entries: ReadonlyMap<string, unknown>,
  meta: ReadonlyMap<string, SceneMeta>,
): Map<string, unknown> {
  // Cards with nothing on them are left out, to keep the file small.
  const kept = [...meta.values()].filter((m) => m.synopsis?.trim() || m.color);
  return writeCollection(entries, SCENES_ENTRY, sceneMetaSchema, kept);
}

export function changeSceneMeta(
  meta: ReadonlyMap<string, SceneMeta>,
  id: string,
  change: { synopsis?: string; color?: CardColor | null },
): Map<string, SceneMeta> {
  const next = new Map(meta);
  next.set(id, { ...(meta.get(id) ?? { id }), ...change });
  return next;
}

/** Where a scene's elements go when it is moved, as top-level element indexes. */
export type SceneMove = {
  /** First element of the scene being moved (its heading). */
  readonly from: number;
  /** One past its last element. */
  readonly to: number;
  /** The element index it goes in front of, counted before the move. */
  readonly before: number;
};

/**
 * Works out how to move the scene starting at fromId so it sits in front of
 * the scene starting at beforeId, or at the end when beforeId is null. Null
 * when the move changes nothing.
 */
export function planSceneMove(
  lines: readonly { id: string; type: string }[],
  fromId: string,
  beforeId: string | null,
): SceneMove | null {
  const from = lines.findIndex((l) => l.id === fromId && l.type === "sceneHeading");
  if (from === -1) return null;
  let to = from + 1;
  while (to < lines.length && lines[to]!.type !== "sceneHeading") to++;
  let before: number;
  if (beforeId === null) before = lines.length;
  else {
    before = lines.findIndex((l) => l.id === beforeId && l.type === "sceneHeading");
    if (before === -1) return null;
  }
  // In front of itself, or of the scene right after it, is where it already is.
  if (before >= from && before <= to) return null;
  return { from, to, before };
}
