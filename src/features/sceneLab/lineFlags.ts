import { z } from "zod";
import { readCollection, writeCollection } from "../../core/format/collection";

// Line flags: the writer marks a line against a checklist, to see whether it
// earns its place. A flag is only a note. It never changes or deletes the line.
// Kept in story/line-flags.json, one item per flagged line, keyed by the
// line's element id. A deleted line's flags stay in the file.

export const LINE_FLAGS_ENTRY = "story/line-flags.json";

export type LineFlagKind = { readonly key: string; readonly label: string; readonly short: string };

// The checklist, in the order it is shown. Keys are stored in the file:
// never change an existing key, only its labels.
export const LINE_FLAGS: readonly LineFlagKind[] = [
  { key: "character", label: "Reveals character", short: "Character" },
  { key: "want", label: "Expresses a Want", short: "Want" },
  { key: "pushback", label: "Creates pushback", short: "Pushback" },
  { key: "revealConceal", label: "Reveals or conceals", short: "Reveals/conceals" },
  { key: "advances", label: "Advances the scene", short: "Advances" },
  { key: "subtext", label: "Builds subtext", short: "Subtext" },
  { key: "repeats", label: "Repeats", short: "Repeats" },
  { key: "removable", label: "Removable", short: "Removable" },
];

const itemSchema = z.looseObject({
  id: z.string().min(1),
  flags: z.array(z.string()),
});
type Item = z.infer<typeof itemSchema>;

export function readLineFlags(entries: ReadonlyMap<string, unknown>): Map<string, readonly string[]> {
  const { items } = readCollection(entries, LINE_FLAGS_ENTRY, itemSchema);
  return new Map(items.map((item) => [item.id, item.flags]));
}

export function writeLineFlags(
  entries: ReadonlyMap<string, unknown>,
  flags: ReadonlyMap<string, readonly string[]>,
): Map<string, unknown> {
  // Lines with no flags are left out, to keep the file small.
  const items: Item[] = [...flags].filter(([, f]) => f.length > 0).map(([id, f]) => ({ id, flags: [...f] }));
  return writeCollection(entries, LINE_FLAGS_ENTRY, itemSchema, items);
}

/** Turns one flag on a line on or off. */
export function setLineFlag(
  flags: ReadonlyMap<string, readonly string[]>,
  lineId: string,
  key: string,
  on: boolean,
): Map<string, readonly string[]> {
  const others = (flags.get(lineId) ?? []).filter((k) => k !== key);
  const next = new Map(flags);
  next.set(lineId, on ? [...others, key] : others);
  return next;
}

/** The short tag shown beside a flagged line, in checklist order. Unknown keys come last, as they are. */
export function flagTag(keys: readonly string[]): string {
  const known = LINE_FLAGS.filter((f) => keys.includes(f.key)).map((f) => f.short);
  const unknown = keys.filter((k) => !LINE_FLAGS.some((f) => f.key === k));
  return [...known, ...unknown].join(" · ");
}
