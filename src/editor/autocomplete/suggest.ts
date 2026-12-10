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

/** A typed name with nothing else on the line, in capitals: "ARJUN", "DR. RAO (V.O.)". */
const CAPS_NAME = /^[A-Z][A-Z0-9 .'-]{0,29}(\s*\([^)]*\))?$/;

/**
 * The speaker named on line i, or null. A Character line always names one.
 * An action line does too when the next line is dialogue or a parenthetical,
 * or when it is a short line in capitals, so names typed before the line was
 * made a Character line are still known.
 */
export function speakerAt(lines: readonly Line[], i: number): string | null {
  const line = lines[i];
  if (!line) return null;
  if (line.type === "character") return cueName(line.text) || null;
  if (line.type !== "action") return null;
  const text = line.text.trim();
  if (!text || text.length > 40) return null;
  const next = lines[i + 1];
  if (next && (next.type === "dialogue" || next.type === "parenthetical")) return cueName(text) || null;
  if (CAPS_NAME.test(text) && cueName(text).split(/\s+/).length <= 3) return cueName(text) || null;
  return null;
}

/** Names from the script. The line at index skip (the one being typed) is left out. */
export function collectNames(lines: readonly Line[], skip = -1): Names {
  const characters = new Map<string, number>();
  const locations = new Map<string, number>();
  const times = new Map<string, number>();
  lines.forEach((line, i) => {
    if (i === skip) return;
    const speaker = speakerAt(lines, i);
    if (speaker) bump(characters, speaker);
    if (line.type === "sceneHeading") {
      const h = parseHeading(line.text);
      if (!h) return;
      bump(locations, upper(h.location.trim()));
      if (h.time) bump(times, upper(h.time.trim()));
    }
  });
  for (const t of DEFAULT_TIMES) if (!times.has(t)) times.set(t, 0);
  return { characters: ranked(characters), locations: ranked(locations), times: ranked(times) };
}

function matching(list: readonly string[], typed: string): string[] {
  const t = upper(typed);
  return list.filter((item) => item.startsWith(t) && item !== t).slice(0, MAX_ITEMS);
}

/** Letters typed on an action line before names are offered, so ordinary action is left alone. */
export const ACTION_MIN_LETTERS = 2;

/** The usual cue extensions, as WriterSolo offers them. (CONT'D) moves first when the same character speaks again. */
export const EXTENSIONS = ["(CONT'D)", "(O.S.)", "(V.O.)", "(O.C.)", "(SUBTITLE)", "(PHONE)"];

/**
 * True when an action line may be the start of a character cue: at least two
 * letters, nothing in brackets yet. Capitals do not matter; whether a known
 * name starts that way decides it.
 */
export function mayBeCue(text: string): boolean {
  const typed = text.trimStart();
  return [...typed].length >= ACTION_MIN_LETTERS && !typed.includes("(");
}

/** Extensions that fit what is typed so far. */
function extensionsFor(partial: string, name: string, lastSpeaker: string | null): string[] {
  const p = upper(partial);
  const order = name === lastSpeaker ? EXTENSIONS : [...EXTENSIONS.slice(1), EXTENSIONS[0]!];
  return order.filter((e) => e.startsWith(p) && e !== p);
}

/**
 * Suggestions for the line being typed, with the cursor at its end.
 * lastSpeaker is the previous cue in the same scene, so (CONT'D) comes first
 * when a character speaks again.
 */
export function suggestionsFor(line: Line, names: Names, lastSpeaker: string | null = null): Suggestions | null {
  // A name typed straight onto an action line, the way many writers start a cue.
  if (line.type === "action") {
    if (!mayBeCue(line.text)) return null;
    return suggestionsFor({ type: "character", text: line.text }, names, lastSpeaker);
  }
  if (line.type === "character") {
    const typed = line.text.trimStart();
    if (typed.length === 0) return null;
    const lead = line.text.length - typed.length;
    // "MEERA (" or "MEERA (V": offer the extensions that fit.
    const open = typed.lastIndexOf("(");
    if (open !== -1) {
      if (typed.includes(")", open)) return null;
      const items = extensionsFor(typed.slice(open), cueName(typed.slice(0, open)), lastSpeaker);
      return items.length ? { items, replaceFrom: lead + open, replaceTo: line.text.length } : null;
    }
    // "MEERA " after a known name: offer the extensions too.
    if (typed.endsWith(" ") && names.characters.includes(cueName(typed))) {
      return { items: extensionsFor("", cueName(typed), lastSpeaker), replaceFrom: line.text.length, replaceTo: line.text.length };
    }
    const items = matching(names.characters, typed);
    // The same character speaking again in the scene: "SHEKHAR (CONT'D)" comes first.
    if (lastSpeaker && lastSpeaker.startsWith(upper(typed))) {
      const again = `${lastSpeaker} ${EXTENSIONS[0]!}`;
      const rest = items.filter((item) => item !== lastSpeaker);
      items.splice(0, items.length, again, ...rest.slice(0, MAX_ITEMS - 1));
    }
    return items.length ? { items, replaceFrom: lead, replaceTo: line.text.length } : null;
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
