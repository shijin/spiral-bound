import type { ElementType, ScreenplayElement } from "../model/screenplay";
import { layoutElement, type LaidOutElement } from "./layoutElement";
import type { PageLayout } from "./pageSpec";
import { monospaceMeasure, type Measure } from "./wrap";

// Splits a script into pages. This is the one place page breaks are decided;
// the screen and the PDF both draw the pages this returns.
//
// The rules follow common screenplay practice:
// - Blank lines before an element are dropped at the top of a page.
// - A scene heading is never the last thing on a page. It moves to the next
//   page unless at least two lines of what follows fit with it.
// - A character cue always stays with at least one line of its speech.
// - A speech may break between lines of dialogue. The first page gets
//   (MORE) under it, and the next page repeats the name with (CONT'D).
//   At least two lines stay on each side, and a parenthetical is never
//   the last line before the break.
// - Action may break between lines with at least two lines on each side.
//   Anything else that does not fit moves whole to the next page.

export type PageLine = {
  /** Line on the page, counted from 0 at the top margin. */
  y: number;
  /** Characters from the left margin. */
  indent: number;
  width: number;
  align: "left" | "right";
  text: string;
  /** "more" is the (MORE) marker under a speech that breaks. */
  kind: ElementType | "more";
  /** The element this line belongs to. Null for (MORE). */
  elementId: string | null;
  /** Set on the first line of a scene heading when scene numbers are on. */
  sceneNumber?: string;
};

export type Page = {
  /** 1 for the first page. Printed from page 2 on. */
  number: number;
  lines: PageLine[];
};

export type PaginateOptions = {
  showMoreContinued: boolean;
  /** Whether scene numbers are attached to headings. */
  sceneNumbers: boolean;
  measure: Measure;
};

const DEFAULTS: PaginateOptions = { showMoreContinued: true, sceneNumbers: false, measure: monospaceMeasure };

const MORE = "(MORE)";
const CONTD = " (CONT'D)";
const MIN_LINES_EACH_SIDE = 2;

/** Scene numbers: a locked number such as "12A" wins; others count 1, 2, 3. */
export function numberScenes(elements: readonly ScreenplayElement[]): Map<string, string> {
  const out = new Map<string, string>();
  let next = 1;
  for (const e of elements) {
    if (e.type !== "sceneHeading") continue;
    if (e.sceneNumber) {
      out.set(e.id, e.sceneNumber);
      const n = parseInt(e.sceneNumber, 10);
      if (!Number.isNaN(n)) next = n + 1;
    } else {
      out.set(e.id, String(next));
      next++;
    }
  }
  return out;
}

type Row = { el: LaidOutElement; text: string; first: boolean };

function rowsOf(el: LaidOutElement): Row[] {
  return el.lines.map((text, i) => ({ el, text, first: i === 0 }));
}

export function paginate(
  elements: readonly ScreenplayElement[],
  page: PageLayout,
  options: Partial<PaginateOptions> = {},
): Page[] {
  const opts = { ...DEFAULTS, ...options };
  const laid = elements.map((e) => layoutElement(e, page, opts.measure));
  const sceneNumbers = opts.sceneNumbers ? numberScenes(elements) : new Map<string, string>();
  const max = page.linesPerPage;

  const pages: Page[] = [{ number: 1, lines: [] }];
  let y = 0;
  const current = () => pages[pages.length - 1] as Page;
  const newPage = () => {
    pages.push({ number: pages.length + 1, lines: [] });
    y = 0;
  };
  const space = (el: LaidOutElement) => (y === 0 ? 0 : el.layout.spaceBefore);

  const put = (row: Row, textOverride?: string) => {
    const { el } = row;
    const line: PageLine = {
      y,
      indent: el.layout.indent,
      width: el.layout.width,
      align: el.layout.align,
      text: textOverride ?? row.text,
      kind: el.type,
      elementId: el.id,
    };
    const number = row.first ? sceneNumbers.get(el.id) : undefined;
    if (number !== undefined) line.sceneNumber = number;
    current().lines.push(line);
    y++;
  };

  const putMore = (cue: LaidOutElement) => {
    current().lines.push({
      y,
      indent: cue.layout.indent,
      width: cue.layout.width,
      align: "left",
      text: MORE,
      kind: "more",
      elementId: null,
    });
    y++;
  };

  /** Places rows of one element, starting a gap first. */
  const putElement = (el: LaidOutElement, rows: Row[] = rowsOf(el)) => {
    y += space(el);
    for (const r of rows) put(r);
  };

  /** Lines the start of element i needs to sit with whatever precedes it. */
  const minStart = (i: number): number => {
    const el = laid[i];
    if (!el) return 0;
    if (el.type === "character") {
      const speech = speechAt(i);
      const rows = speech.reduce((n, s) => n + s.lines.length, 0);
      return el.layout.spaceBefore + Math.min(rows, el.lines.length + 1);
    }
    return el.layout.spaceBefore + Math.min(el.lines.length, MIN_LINES_EACH_SIDE);
  };

  /** A character cue and the parentheticals and dialogue right after it. */
  const speechAt = (i: number): LaidOutElement[] => {
    const out: LaidOutElement[] = [];
    const first = laid[i];
    if (!first) return out;
    out.push(first);
    for (let j = i + 1; j < laid.length; j++) {
      const el = laid[j];
      if (!el || (el.type !== "parenthetical" && el.type !== "dialogue")) break;
      out.push(el);
    }
    return out;
  };

  const placeSpeech = (speech: LaidOutElement[]) => {
    const cue = speech[0] as LaidOutElement;
    let rows: Row[] = speech.flatMap(rowsOf);
    let cueLines = cue.lines.length;
    let gap = space(cue);

    for (;;) {
      if (y + gap + rows.length <= max) {
        y += gap;
        for (const r of rows) put(r);
        return;
      }
      // Find the latest break that keeps the rules, leaving a line for (MORE).
      const reserve = opts.showMoreContinued ? 1 : 0;
      const fit = max - y - gap - reserve;
      let k = -1;
      for (let cand = Math.min(fit, rows.length - MIN_LINES_EACH_SIDE); cand > cueLines; cand--) {
        const before = rows[cand - 1] as Row;
        const after = rows[cand] as Row;
        // Count dialogue lines only; a parenthetical is not spoken.
        let spokenBefore = 0;
        for (let r = cueLines; r < cand; r++) if (rows[r]?.el.type === "dialogue") spokenBefore++;
        if (before.el.type !== "dialogue") continue; // never end on a parenthetical
        if (spokenBefore < MIN_LINES_EACH_SIDE) continue;
        if (after.el === before.el || after.el.type === "parenthetical" || after.el.type === "dialogue") {
          k = cand;
          break;
        }
      }
      if (k === -1) {
        if (y === 0) {
          // A speech longer than a whole page: break wherever it must.
          k = Math.max(cueLines + 1, Math.min(fit, rows.length - 1));
        } else {
          newPage();
          gap = 0;
          continue;
        }
      }
      y += gap;
      for (const r of rows.slice(0, k)) put(r);
      if (opts.showMoreContinued) putMore(cue);
      newPage();
      gap = 0;
      // Repeat the name at the top of the next page.
      const contd = opts.showMoreContinued ? CONTD : "";
      const cueRows: Row[] = cue.lines.map((text, i) => ({
        el: cue,
        text: i === cue.lines.length - 1 ? text + contd : text,
        first: false,
      }));
      cueLines = cueRows.length;
      rows = [...cueRows, ...rows.slice(k)];
    }
  };

  const placeSplittable = (el: LaidOutElement) => {
    let rows = rowsOf(el);
    let gap = space(el);
    for (;;) {
      if (y + gap + rows.length <= max) {
        y += gap;
        for (const r of rows) put(r);
        return;
      }
      const fit = max - y - gap;
      const k = Math.min(fit, rows.length - MIN_LINES_EACH_SIDE);
      if (k >= MIN_LINES_EACH_SIDE || (y === 0 && fit > 0)) {
        const take = y === 0 ? Math.min(fit, rows.length) : k;
        y += gap;
        for (const r of rows.slice(0, take)) put(r);
        rows = rows.slice(take);
      }
      newPage();
      gap = 0;
      if (rows.length === 0) return;
    }
  };

  for (let i = 0; i < laid.length; i++) {
    const el = laid[i] as LaidOutElement;

    if (el.type === "character") {
      const speech = speechAt(i);
      placeSpeech(speech);
      i += speech.length - 1;
      continue;
    }

    if (el.type === "sceneHeading") {
      const need = space(el) + el.lines.length + minStart(i + 1);
      if (y > 0 && y + need > max) newPage();
      putElement(el);
      continue;
    }

    if (el.type === "action" || el.type === "dialogue" || el.type === "parenthetical") {
      placeSplittable(el);
      continue;
    }

    // Transitions and shots move whole.
    if (y > 0 && y + space(el) + el.lines.length > max) newPage();
    putElement(el);
  }

  return pages;
}
