import { z } from "zod";

// Phase 2 onward keeps each kind of story data (characters, scene cards,
// notes) in its own entry with the same shape: { items: [...] }. These two
// functions read and write any of them, keeping what they cannot read.

const collectionSchema = z.looseObject({ items: z.array(z.unknown()) });

export type CollectionRead<T> = {
  readonly items: T[];
  /** Items that could not be read. They are written back unchanged. */
  readonly unreadable: unknown[];
};

export function readCollection<T>(
  entries: ReadonlyMap<string, unknown>,
  path: string,
  itemSchema: z.ZodType<T>,
): CollectionRead<T> {
  const raw = entries.get(path);
  if (raw === undefined) return { items: [], unreadable: [] };
  const collection = collectionSchema.safeParse(raw);
  if (!collection.success) return { items: [], unreadable: [raw] };
  const items: T[] = [];
  const unreadable: unknown[] = [];
  for (const item of collection.data.items) {
    const parsed = itemSchema.safeParse(item);
    if (parsed.success) items.push(parsed.data);
    else unreadable.push(item);
  }
  return { items, unreadable };
}

/** A copy of the entries with one collection replaced. Nothing unreadable is lost. */
export function writeCollection<T>(
  entries: ReadonlyMap<string, unknown>,
  path: string,
  itemSchema: z.ZodType<T>,
  items: readonly T[],
): Map<string, unknown> {
  const next = new Map(entries);
  const existing = entries.get(path);
  // A whole entry we cannot read is moved aside rather than overwritten.
  if (existing !== undefined && !collectionSchema.safeParse(existing).success) {
    next.set(`recovered/${path.replace(/[/.]/g, "-")}-unreadable.json`, existing);
    next.set(path, { items: [...items] });
    return next;
  }
  const { unreadable } = readCollection(entries, path, itemSchema);
  next.set(path, { items: [...items, ...unreadable] });
  return next;
}
