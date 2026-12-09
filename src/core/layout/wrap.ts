// Line wrapping for one element. Words move to the next line whole; a
// single word longer than the line (a long URL, say) is cut at the width.
//
// Widths are counted with a `measure` function. For Courier every visible
// character is one column, which is the default here. Indic scripts are
// measured from the real font in a later step (P1.12) by passing a
// different function.

export type Measure = (text: string) => number;

const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });

// Plain English text: every character is one grapheme, so the slow grapheme
// count can be skipped. This keeps layout of a long script quick.
const PRINTABLE_ASCII = /^[\x20-\x7e]*$/;

/** One column per visible character (grapheme), as in Courier. */
export const monospaceMeasure: Measure = (text) =>
  PRINTABLE_ASCII.test(text) ? text.length : Array.from(segmenter.segment(text)).length;

function graphemes(text: string): string[] {
  return Array.from(segmenter.segment(text), (s) => s.segment);
}

/** Cuts a word that is wider than the line into pieces that fit. */
function breakLongWord(word: string, width: number, measure: Measure): string[] {
  const pieces: string[] = [];
  let piece = "";
  for (const g of graphemes(word)) {
    if (piece && measure(piece + g) > width) {
      pieces.push(piece);
      piece = g;
    } else {
      piece += g;
    }
  }
  if (piece) pieces.push(piece);
  return pieces;
}

/** Wraps text to lines no wider than `width`. Always returns at least one line. */
export function wrapText(text: string, width: number, measure: Measure = monospaceMeasure): string[] {
  if (width < 1) throw new RangeError("width must be at least 1");
  const words = text.split(/ +/).filter((w) => w.length > 0);
  if (words.length === 0) return [""];

  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (measure(candidate) <= width) {
      line = candidate;
      continue;
    }
    if (line) lines.push(line);
    if (measure(word) <= width) {
      line = word;
    } else {
      const pieces = breakLongWord(word, width, measure);
      lines.push(...pieces.slice(0, -1));
      line = pieces[pieces.length - 1] ?? "";
    }
  }
  lines.push(line);
  return lines;
}
