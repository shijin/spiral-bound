import type { ElementType, Mark, TextRun } from "../../core/model/screenplay";

// Tidy-ups shared by every script import. Other apps let writers type a scene
// heading as an action line, or type scene numbers into the heading itself;
// these turn such lines into what the writer meant.

/** A line read from another app, before it gets an id. */
export type ImportedLine = {
  type: ElementType;
  content: TextRun[];
  /** A scene number the other app stored apart from the text. */
  number?: string;
  /** The type was set on purpose (forced in Fountain, or a file this app wrote), so it is never guessed again. */
  forced?: boolean;
};

/**
 * What to do with scene numbers typed at the start of a heading.
 * lock: move them out of the text and keep them as the scene's number.
 * keep-text: leave the heading text exactly as it was.
 * renumber: remove them; scenes are numbered 1, 2, 3 in order.
 */
export type NumberMode = "lock" | "keep-text" | "renumber";

export type CleanupReport = {
  /** Lines typed as action that are really scene headings. */
  headingsFromAction: number;
  /** Typed numbers moved out of heading text (lock) or removed (renumber). */
  numbersFound: number;
  /** Numbers given to headings that had none or repeated an earlier one. */
  numbersAdded: { heading: string; number: string }[];
  /** Character names that ended in a colon, like "ARJUN:". */
  cuesFixed: number;
  /** Speeches split over several dialogue lines, joined back into one. */
  dialogueJoined: number;
};

export type CleanedLine = {
  type: ElementType;
  content: TextRun[];
  sceneNumber?: string;
};

const PREFIX = String.raw`(?:(?:FLASHBACK|FLASH BACK|BACK TO PRESENT|DREAM|MONTAGE|INTERCUT)\s*[–—:-]\s*)?`;
const PLACE = String.raw`(?:INT\.?\s*\/\s*EXT|EXT\.?\s*\/\s*INT|I\/E|INT|EXT|EST)(?:\.|\s)`;
const NUMBER = String.raw`(\d{1,4}[A-Z]{0,2})(?:\s*[.:)]\s*|\s+)`;

// Capital letters only, so an action line such as "Interior lights flicker" stays action.
const HEADING_LINE = new RegExp(`^(?:${NUMBER})?${PREFIX}${PLACE}`);
const LEADING_NUMBER = new RegExp(`^${NUMBER}(?=\\S)`);

export function lineText(content: readonly TextRun[]): string {
  return content.map((r) => r.text).join("");
}

export function looksLikeHeading(text: string): boolean {
  return HEADING_LINE.test(text.trim());
}

/** Same marks in the same order. */
function sameMarks(a: readonly Mark[] = [], b: readonly Mark[] = []): boolean {
  return a.length === b.length && a.every((m, i) => m === b[i]);
}

/** Joins runs with the same marks, turns tabs and line breaks into spaces, trims the ends. */
export function tidyRuns(runs: readonly TextRun[]): TextRun[] {
  const out: TextRun[] = [];
  for (const run of runs) {
    const text = run.text.replace(/[\t\r\n]+/g, " ");
    if (!text) continue;
    const last = out.at(-1);
    if (last && sameMarks(last.marks, run.marks)) out[out.length - 1] = { ...last, text: last.text + text };
    else out.push(run.marks?.length ? { text, marks: run.marks } : { text });
  }
  return trimEnd(trimStart(out));
}

function trimStart(runs: TextRun[]): TextRun[] {
  return dropChars(runs, (runs[0]?.text.length ?? 0) - (runs[0]?.text.trimStart().length ?? 0), true);
}

function trimEnd(runs: TextRun[]): TextRun[] {
  const out = [...runs];
  while (out.length) {
    const last = out[out.length - 1] as TextRun;
    const text = last.text.trimEnd();
    if (text) {
      out[out.length - 1] = { ...last, text };
      break;
    }
    out.pop();
  }
  return out;
}

/** Removes count characters from the start of the runs. */
function dropChars(runs: readonly TextRun[], count: number, thenTrim = false): TextRun[] {
  let left = count;
  const out: TextRun[] = [];
  for (const run of runs) {
    if (left >= run.text.length) {
      left -= run.text.length;
      continue;
    }
    out.push(left > 0 ? { ...run, text: run.text.slice(left) } : run);
    left = 0;
  }
  if (thenTrim && out[0] && out[0].text.trimStart() !== out[0].text) return trimStart(out);
  return out;
}

function nextLetter(base: string, used: Set<string>): string {
  for (let i = 0; i < 26 * 27; i++) {
    const letters = i < 26 ? String.fromCharCode(65 + i) : String.fromCharCode(64 + Math.floor(i / 26)) + String.fromCharCode(65 + (i % 26));
    const candidate = base + letters;
    if (!used.has(candidate)) return candidate;
  }
  return base;
}

/**
 * Fixes headings typed as action, character names ending in a colon, and
 * scene numbers typed into heading text. Empty lines are dropped, because the
 * page layout adds the blank lines itself.
 */
export function cleanUpImport(lines: readonly ImportedLine[], mode: NumberMode): { lines: CleanedLine[]; report: CleanupReport } {
  const report: CleanupReport = { headingsFromAction: 0, numbersFound: 0, numbersAdded: [], cuesFixed: 0, dialogueJoined: 0 };
  const cleaned: (CleanedLine & { typed?: string })[] = [];

  for (const line of lines) {
    let content = tidyRuns(line.content);
    let text = lineText(content);
    if (!text) continue;
    let type = line.type;
    if (type === "action" && !line.forced && looksLikeHeading(text)) {
      type = "sceneHeading";
      report.headingsFromAction++;
    }
    if (type === "character" && !line.forced && text.endsWith(":")) {
      content = trimEnd(dropLastChar(content));
      text = lineText(content);
      report.cuesFixed++;
      if (!text) continue;
    }
    let typed = line.number?.trim() || undefined;
    if (type === "sceneHeading" && mode !== "keep-text") {
      const match = LEADING_NUMBER.exec(text);
      if (match?.[1]) {
        typed ??= match[1];
        content = dropChars(content, match[0].length, true);
        report.numbersFound++;
      }
    }
    // A speech broken over two dialogue lines (a hard return mid-sentence) becomes one,
    // so the page wraps it properly.
    const previous = cleaned.at(-1);
    if (type === "dialogue" && !line.forced && previous?.type === "dialogue") {
      previous.content = tidyRuns([...previous.content, { text: " " }, ...content]);
      report.dialogueJoined++;
      continue;
    }
    cleaned.push({ type, content, ...(typed ? { typed } : {}) });
  }

  if (mode === "lock") lockNumbers(cleaned, report);
  return { lines: cleaned.map(({ type, content, sceneNumber }) => ({ type, content, ...(sceneNumber ? { sceneNumber } : {}) })), report };
}

function dropLastChar(runs: readonly TextRun[]): TextRun[] {
  const out = [...runs];
  const last = out.at(-1);
  if (!last) return out;
  if (last.text.length <= 1) out.pop();
  else out[out.length - 1] = { ...last, text: last.text.slice(0, -1) };
  return out;
}

// Typed numbers are kept. A heading with no number, or one that repeats an
// earlier number, gets the previous scene's number plus a letter (2A, 2B),
// the way inserted scenes are numbered in a shooting script.
function lockNumbers(lines: (CleanedLine & { typed?: string })[], report: CleanupReport): void {
  const headings = lines.filter((l) => l.type === "sceneHeading");
  if (!headings.some((h) => h.typed)) return;
  const used = new Set(headings.flatMap((h) => (h.typed ? [h.typed] : [])));
  const given = new Set<string>();
  let previous: string | null = null;
  let counter = 0;
  for (const heading of headings) {
    let number = heading.typed;
    if (!number || given.has(number)) {
      if (previous) {
        const base = previous.replace(/[A-Z]+$/, "");
        number = nextLetter(base, new Set([...used, ...given]));
      } else {
        do counter++;
        while (used.has(String(counter)) || given.has(String(counter)));
        number = String(counter);
      }
      report.numbersAdded.push({ heading: lineText(heading.content), number });
    }
    given.add(number);
    heading.sceneNumber = number;
    previous = number;
  }
}
