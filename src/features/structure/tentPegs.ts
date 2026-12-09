import { z } from "zod";
import { readCollection, writeCollection } from "../../core/format/collection";
import { newId } from "../../core/model/ids";
import { STRUCTURE_ENTRY } from "../../editor/scenes/sequences";

// The tent peg structure: the mentor's map of where the big turns of a film
// fall. Like the glossary, the pegs and their explanations are the mentor's
// own material, so they come from the mentor's spreadsheet (a "Tent Pegs"
// sheet), never from the app's public code.
//
// What a writer does with each peg belongs to the script: what happens there
// in their story, and which scene it is. That is kept in story/structure.json
// beside the sequences, one item of kind "tentPeg" per peg used.

export const ACTS = ["1", "2A", "2B", "3"] as const;
export type Act = (typeof ACTS)[number];

export const ACT_NAMES: Record<Act, string> = {
  "1": "Act 1",
  "2A": "Act 2A",
  "2B": "Act 2B",
  "3": "Act 3",
};

/** One peg as the mentor's sheet describes it. */
export type TentPeg = {
  readonly name: string;
  readonly act: Act;
  /**
   * A rough place on the timeline, from 0 to 100, used only to draw the
   * pegs before any are pinned. The order of the pegs is what matters.
   */
  readonly position: number;
  readonly meaning: string;
  /** Glossary terms to read alongside it. */
  readonly terms: readonly string[];
};

type Cell = { readonly text: string };

function tidy(text: string): string {
  return text.replace(/\r\n?/g, "\n").replace(/[ \t]+/g, " ").trim();
}

function actOf(text: string): Act | null {
  const t = text.toUpperCase().replace(/ACT|\s/g, "");
  if (t === "1" || t === "I") return "1";
  if (t === "2A" || t === "IIA") return "2A";
  if (t === "2B" || t === "IIB") return "2B";
  if (t === "3" || t === "III") return "3";
  return null;
}

/** True when a sheet looks like the tent peg sheet: a header row with "Peg". */
export function isPegSheet(rows: readonly (readonly Cell[])[]): boolean {
  return rows.slice(0, 5).some((r) => r.some((c) => /^(tent ?)?pegs?$/i.test(c.text.trim())));
}

/**
 * Reads the rows of the "Tent Pegs" sheet. Columns are found by their
 * headers: Peg, Act, Position (optional, a percentage), Meaning, Glossary terms.
 * Rows are kept in the order the mentor wrote them.
 */
export function pegsFromRows(rows: readonly (readonly Cell[])[]): TentPeg[] {
  const headerAt = rows.findIndex((r) => r.some((c) => /^(tent ?)?pegs?$/i.test(c.text.trim())));
  if (headerAt === -1) return [];
  const header = rows[headerAt]!.map((c) => c.text.trim().toLowerCase());
  const col = (pattern: RegExp) => header.findIndex((h) => pattern.test(h));
  const nameCol = col(/^(tent ?)?pegs?$/);
  const actCol = col(/^act/);
  const positionCol = col(/^(position|where|%)/);
  const meaningCol = col(/^(meaning|definition|description|explanation)/);
  const termsCol = col(/glossary|terms?/);

  const pegs: TentPeg[] = [];
  for (const row of rows.slice(headerAt + 1)) {
    const name = tidy(row[nameCol]?.text ?? "");
    const act = actOf(row[actCol]?.text ?? "");
    const raw = Number.parseFloat((row[positionCol]?.text ?? "").replace("%", ""));
    if (!name || !act) continue;
    const position = raw;
    const terms =
      termsCol === -1
        ? []
        : (row[termsCol]?.text ?? "")
            .split(/[,;\n]/)
            .map((t) => t.trim())
            .filter(Boolean);
    pegs.push({ name, act, position, meaning: meaningCol === -1 ? "" : tidy(row[meaningCol]?.text ?? ""), terms });
  }
  // A column formatted as percentages in Excel holds 0.25 for 25%.
  const given = pegs.filter((p) => Number.isFinite(p.position));
  const fractions = given.length > 0 && given.every((p) => p.position <= 1);
  return pegs.map((p, i) => {
    // With no position in the sheet, pegs are spread evenly in order.
    const at = Number.isFinite(p.position)
      ? fractions
        ? p.position * 100
        : p.position
      : pegs.length === 1
        ? 0
        : (i / (pegs.length - 1)) * 100;
    return { ...p, position: Math.min(100, Math.max(0, at)) };
  });
}

// ---- The writer's own pegs, saved with the script ----

export type PegNote = {
  readonly id: string;
  readonly kind: "tentPeg";
  /** The peg's name from the mentor's sheet. Names, not positions, link the two. */
  readonly peg: string;
  /** What happens at this peg in the writer's story. */
  readonly outline: string;
  /** The heading id of the scene it is pinned to, if any. */
  readonly sceneId: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
};

const pegNoteSchema = z.looseObject({
  id: z.string().min(1),
  kind: z.literal("tentPeg"),
  peg: z.string().min(1),
  outline: z.string(),
  sceneId: z.string().min(1).nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export function readPegNotes(entries: ReadonlyMap<string, unknown>): PegNote[] {
  return readCollection(entries, STRUCTURE_ENTRY, pegNoteSchema).items;
}

/** Sequences and anything else in the file are kept: to this schema they are unreadable, and so written back as they were. */
export function writePegNotes(entries: ReadonlyMap<string, unknown>, notes: readonly PegNote[]): Map<string, unknown> {
  return writeCollection(entries, STRUCTURE_ENTRY, pegNoteSchema, notes);
}

function same(a: string, b: string): boolean {
  return a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase();
}

export function pegNoteFor(notes: readonly PegNote[], peg: string): PegNote | null {
  return notes.find((n) => same(n.peg, peg)) ?? null;
}

/**
 * Changes the writer's outline or scene for a peg, making its note on first
 * use. A scene holds one peg at most, so pinning moves it off any other peg.
 * A note left with no outline and no scene is removed.
 */
export function changePegNote(
  notes: readonly PegNote[],
  peg: string,
  change: { outline?: string; sceneId?: string | null },
  now: string,
): PegNote[] {
  const existing = pegNoteFor(notes, peg);
  let next = notes.map((n) =>
    change.sceneId && n.sceneId === change.sceneId && !same(n.peg, peg) ? { ...n, sceneId: null, updatedAt: now } : n,
  );
  if (existing) {
    next = next.map((n) => (n.id === existing.id ? { ...n, ...change, updatedAt: now } : n));
  } else {
    next.push({
      id: newId(),
      kind: "tentPeg",
      peg,
      outline: change.outline ?? "",
      sceneId: change.sceneId ?? null,
      createdAt: now,
      updatedAt: now,
    });
  }
  return next.filter((n) => n.outline.trim() !== "" || n.sceneId !== null);
}

// ---- Where things fall in the script ----

/** How far through the script a page is, from 0 to 100. Page 1 is 0. */
export function percentAt(page: number, totalPages: number): number {
  if (totalPages <= 1) return 0;
  return Math.round(((page - 1) / totalPages) * 100);
}

/** How far through the script each pinned peg's scene is, or null when it is not pinned. */
export function pinnedPercents(
  pegs: readonly TentPeg[],
  notes: readonly PegNote[],
  pageOfScene: (sceneId: string) => number | undefined,
  totalPages: number,
): Map<string, number | null> {
  return new Map(
    pegs.map((p) => {
      const sceneId = pegNoteFor(notes, p.name)?.sceneId;
      const page = sceneId ? pageOfScene(sceneId) : undefined;
      return [p.name, page === undefined || totalPages === 0 ? null : percentAt(page, totalPages)] as const;
    }),
  );
}

/**
 * Where each peg sits on the timeline, from 0 to 100. A pinned peg sits
 * where its scene really falls. The pegs between pinned ones are spaced
 * evenly in the guide's order, so the guide gives the sequence of the pegs,
 * never a page they must land on.
 */
export function timelinePositions(pegs: readonly TentPeg[], actual: ReadonlyMap<string, number | null>): number[] {
  const known = pegs.map((p) => actual.get(p.name) ?? null);
  return known.map((at, i) => {
    if (at !== null) return at;
    // The nearest pinned pegs before and after, or the start and end of the script.
    let before = i - 1;
    while (before >= 0 && known[before] === null) before--;
    let after = i + 1;
    while (after < pegs.length && known[after] === null) after++;
    const from = before >= 0 ? { at: known[before]!, guide: pegs[before]!.position } : { at: 0, guide: 0 };
    const to = after < pegs.length ? { at: known[after]!, guide: pegs[after]!.position } : { at: 100, guide: 100 };
    // Spaced between them in the shape of the guide's diagram.
    const span = to.guide - from.guide;
    const share = span > 0 ? (pegs[i]!.position - from.guide) / span : 0.5;
    return Math.round(from.at + (to.at - from.at) * Math.min(1, Math.max(0, share)));
  });
}

/**
 * Where each act starts and ends on the timeline. An act ends at its last
 * peg, such as Lock In for Act 1, wherever the writer put that peg.
 */
export function actBands(pegs: readonly TentPeg[], positions: readonly number[]): { act: Act; from: number; to: number }[] {
  const present = ACTS.filter((a) => pegs.some((p) => p.act === a));
  const endOf = (act: Act) => {
    const last = pegs.map((p, i) => ({ p, i })).filter(({ p }) => p.act === act).pop();
    return last ? positions[last.i]! : 0;
  };
  let from = 0;
  return present.map((act, i) => {
    const to = i === present.length - 1 ? 100 : Math.max(from, endOf(act));
    const band = { act, from, to };
    from = to;
    return band;
  });
}

/** The act a point in the script is in, by where the acts end on the timeline. */
export function actAt(percent: number, bands: readonly { act: Act; from: number; to: number }[]): Act {
  return (bands.find((b) => percent <= b.to) ?? bands[bands.length - 1])?.act ?? "1";
}

/**
 * Carries a beat's outline and scene to its new name when the writer renames
 * one of their own beats. Left as it is when the new name already has a note.
 */
export function renamePegNote(notes: readonly PegNote[], from: string, to: string, now: string): PegNote[] {
  if (!to.trim() || same(from, to) || pegNoteFor(notes, to)) return [...notes];
  return notes.map((n) => (same(n.peg, from) ? { ...n, peg: to.trim(), updatedAt: now } : n));
}
