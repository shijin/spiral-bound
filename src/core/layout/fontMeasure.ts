import { CHARS_PER_INCH, FONT_SIZE_PT } from "./pageSpec";
import { monospaceMeasure, type Measure } from "./wrap";

// Measures text with the real fonts, so Malayalam, Tamil and Hindi lines
// wrap where they will actually print. Latin text and punctuation are set
// in Courier, where every character is one column by definition, so they
// are counted rather than measured. (Courier Prime's own width is a hair
// over one column, which would otherwise wrap a full 60 character line.)
// Indic text is shaped by its Noto font and can be wider or narrower than
// its letter count suggests.
//
// The fonts are passed in rather than loaded here, so this stays pure and
// works the same in a test, a worker and the PDF exporter.

/** The part of a font this needs: what fontkit's font objects provide. */
export type ShapingFont = {
  unitsPerEm: number;
  layout(text: string): { advanceWidth: number };
};

export type Script = "latin" | "malayalam" | "tamil" | "devanagari";

export type ScriptFonts = {
  malayalam: ShapingFont;
  tamil: ShapingFont;
  devanagari: ShapingFont;
};

const ZWNJ = 0x200c;
const ZWJ = 0x200d;

function scriptOfCodePoint(cp: number): Script | null {
  if (cp >= 0x0d00 && cp <= 0x0d7f) return "malayalam";
  if (cp >= 0x0b80 && cp <= 0x0bff) return "tamil";
  if ((cp >= 0x0900 && cp <= 0x097f) || (cp >= 0xa8e0 && cp <= 0xa8ff)) return "devanagari";
  if (cp === ZWNJ || cp === ZWJ) return null; // joins with the letters around it
  return "latin";
}

/** Splits text into runs that each use one font. */
export function splitScripts(text: string): { script: Script; text: string }[] {
  const runs: { script: Script; text: string }[] = [];
  for (const ch of text) {
    const own = scriptOfCodePoint(ch.codePointAt(0) ?? 0);
    const last = runs[runs.length - 1];
    const script = own ?? last?.script ?? "latin";
    if (last && last.script === script) last.text += ch;
    else runs.push({ script, text: ch });
  }
  return runs;
}

/** Width of one column of 12 point Courier, in points. */
const COLUMN_PT = 72 / CHARS_PER_INCH;

export function makeFontMeasure(fonts: ScriptFonts, sizePt: number = FONT_SIZE_PT): Measure {
  // Shaping is slow next to wrapping, and scripts repeat words a lot, so
  // each word's width is remembered. Words are measured on their own,
  // which is safe because no shaping happens across a space.
  const cache = new Map<string, number>();

  const runColumns = (script: Script, text: string): number => {
    if (script === "latin") return monospaceMeasure(text);
    const font = fonts[script];
    return (font.layout(text).advanceWidth / font.unitsPerEm) * sizePt / COLUMN_PT;
  };

  const wordColumns = (word: string): number => {
    const hit = cache.get(word);
    if (hit !== undefined) return hit;
    let cols = 0;
    for (const run of splitScripts(word)) cols += runColumns(run.script, run.text);
    if (cache.size > 20000) cache.clear();
    cache.set(word, cols);
    return cols;
  };

  return (text) => {
    let cols = 0;
    let first = true;
    for (const word of text.split(" ")) {
      if (!first) cols += 1; // a Courier space is one column
      first = false;
      if (word) cols += wordColumns(word);
    }
    return cols;
  };
}
