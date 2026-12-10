import type { ElementType } from "../../core/model/screenplay";

// Autocomplete for character cues and scene headings, built only from what
// is already in the script. No lists from outside, nothing leaves the page.

export type Line = { type: ElementType; text: string };

export type Names = {
  characters: string[];
  locations: string[];
  times: string[];
};

export type Suggestions = {
  items: string[];
  /** Where in the line the chosen item replaces text, as character offsets. */
  replaceFrom: number;
  replaceTo: number;
};

const HEADING = /^((?:int|ext|est|i\/e|int\.?\/ext)\.\s+)(.*)$/i;
const DEFAULT_TIMES = ["DAY", "NIGHT", "CONTINUOUS", "LATER", "MORNING", "EVENING", "MOMENTS LATER"];
const MAX_ITEMS = 6;

function upper(text: string): string {
  return text.normalize("NFC").toLocaleUpperCase();
}

/** "Meera (V.O.)" and "MEERA (CONT'D)" are both MEERA. */
export function cueName(text: string): string {
  return upper(text.replace(/\s*\([^)]*\)\s*$/, "").trim());
}

/** Splits "INT. OLD HOUSE - NIGHT" into its parts. Null if not a heading. */
export function parseHeading(text: string): {
  locationStart: number;
  location: string;
  timeStart: number | null;
  time: string | null;
} | null {
  const m = HEADING.exec(text);
  if (!m) return null;
  const prefix = m[1] ?? "";
  const rest = m[2] ?? "";
  const dash = rest.indexOf(" - ");
  if (dash === -1) {
    return { locationStart: prefix.length, location: rest, timeStart: null, time: null };
  }
  return {
    locationStart: prefix.length,
    location: rest.slice(0, dash),
    timeStart: prefix.length + dash + 3,
    time: rest.slice(dash + 3),
  };
}

/** Most used first, then alphabetical. */
function ranked(counts: Map<string, number>): string[] {
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([name]) => name);
}

function bump(counts: Map<string, number>, key: string) {
  if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
}

export function collectNames(lines: readonly Line[]): Names {
  const characters = new Map<string, number>();
  const locations = new Map<string, number>();
  const times = new Map<string, number>();
  for (const line of lines) {
    if (line.type === "character") bump(characters, cueName(line.text));
    if (line.type === "sceneHeading") {
      const h = parseHeading(line.text);
      if (!h) continue;
      bump(locations, upper(h.location.trim()));
      if (h.time) bump(times, upper(h.time.trim()));
    }
  }
  for (const t of DEFAULT_TIMES) if (!times.has(t)) times.set(t, 0);
  return { characters: ranked(characters), locations: ranked(locations), times: ranked(times) };
}

function matching(list: readonly string[], typed: string): string[] {
  const t = upper(typed);
  return list.filter((item) => item.startsWith(t) && item !== t).slice(0, MAX_ITEMS);
}

/**
 * True when an action line looks like the start of a character cue: no
 * small letters yet. "M" or "MEE" may be a name; "Meera walks" is action.
 * Scripts without capitals, like Malayalam, always pass, and the list then
 * closes as soon as the text stops matching a name.
 */
export function mayBeCue(text: string): boolean {
  const typed = text.trimStart();
  return typed.length > 0 && typed === typed.toLocaleUpperCase() && !typed.includes("(");
}

/** Suggestions for the line being typed, with the cursor at its end. */
export function suggestionsFor(line: Line, names: Names): Suggestions | null {
  // A name typed straight onto an action line, the way many writers start a cue.
  if (line.type === "action") {
    if (!mayBeCue(line.text)) return null;
    return suggestionsFor({ type: "character", text: line.text }, names);
  }
  if (line.type === "character") {
    const typed = line.text.trimStart();
    if (typed.length === 0 || typed.includes("(")) return null;
    const items = matching(names.characters, typed);
    return items.length ? { items, replaceFrom: line.text.length - typed.length, replaceTo: line.text.length } : null;
  }
  if (line.type === "sceneHeading") {
    const h = parseHeading(line.text);
    if (!h) return null;
    if (h.timeStart === null) {
      if (h.location.trim().length === 0) return null;
      const items = matching(names.locations, h.location);
      return items.length ? { items, replaceFrom: h.locationStart, replaceTo: line.text.length } : null;
    }
    const items = matching(names.times, h.time ?? "");
    return items.length ? { items, replaceFrom: h.timeStart, replaceTo: line.text.length } : null;
  }
  return null;
}
