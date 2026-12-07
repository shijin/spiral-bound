import PDFDocument from "pdfkit";
import { splitScripts, type Script } from "../../core/layout/fontMeasure";
import type { Page, PageLine } from "../../core/layout/paginate";
import { CHARS_PER_INCH, FONT_SIZE_PT, LINES_PER_INCH, type PageLayout } from "../../core/layout/pageSpec";
import { wrapText } from "../../core/layout/wrap";
import type { SceneNumberMode } from "../../core/model/project";
import type { Mark, ScreenplayElement, TitlePage } from "../../core/model/screenplay";
import { makeLineStyler } from "./styledLines";

// Draws the pages the layout engine made onto PDF pages. Nothing here
// decides where a page breaks: the screen and the PDF share one engine, so
// they always have the same pages. This only turns lines into ink.

/** The font files, as bytes. Courier for Latin text, Noto for the Indian scripts. */
export type PdfFonts = Record<Script, Uint8Array> & {
  latinBold: Uint8Array;
  latinItalic: Uint8Array;
  latinBoldItalic: Uint8Array;
};

type FontName = Script | "latinBold" | "latinItalic" | "latinBoldItalic";

export type PdfInput = {
  pages: readonly Page[];
  /** The script the pages were made from, for its bold, italic and underline. */
  elements: readonly ScreenplayElement[];
  layout: PageLayout;
  titlePage: TitlePage;
  sceneNumbers: SceneNumberMode;
  /** Shown in the PDF's document properties. */
  title: string;
  /** Fixed, so the same script always gives the same file. */
  createdAt: string;
};

const PT_PER_INCH = 72;
const COLUMN_PT = PT_PER_INCH / CHARS_PER_INCH;
const LINE_PT = PT_PER_INCH / LINES_PER_INCH;
// Where the baseline sits inside a 12 point line, worked out the way a
// browser does it from Courier Prime's ascent (1600) and descent (700) per
// 2048 units. This puts the ink at the same height as on screen.
const BASELINE_PT = (LINE_PT + (FONT_SIZE_PT * (1600 - 700)) / 2048) / 2;

const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
const columns = (text: string) => Array.from(segmenter.segment(text)).length;

type Doc = InstanceType<typeof PDFDocument>;

export function renderPdf(input: PdfInput, fonts: PdfFonts): Promise<Uint8Array> {
  const { paper } = input.layout;
  const doc = new PDFDocument({
    size: [paper.widthIn * PT_PER_INCH, paper.heightIn * PT_PER_INCH],
    margin: 0,
    autoFirstPage: false,
    // No built-in default font: in the browser pdfkit cannot load Helvetica,
    // and every word is drawn in our own embedded fonts anyway.
    font: null as unknown as string,
    info: {
      Title: input.title,
      Creator: "Spiral Bound",
      CreationDate: new Date(input.createdAt),
      ModDate: new Date(input.createdAt),
    },
  });
  // Only fonts actually used end up in the file, and only the letters used.
  for (const name of Object.keys(fonts) as FontName[]) doc.registerFont(name, fonts[name]);

  const done = collect(doc);
  if (input.titlePage.title?.trim()) drawTitlePage(doc, input);
  const style = makeLineStyler(input.elements, input.layout);
  for (const page of input.pages) drawPage(doc, page, input, style);
  if (input.pages.length === 0 && !input.titlePage.title?.trim()) doc.addPage();
  doc.end();
  return done;
}

function collect(doc: Doc): Promise<Uint8Array> {
  const chunks: Uint8Array[] = [];
  return new Promise((resolve, reject) => {
    doc.on("data", (chunk: Uint8Array) => chunks.push(chunk));
    doc.on("error", reject);
    doc.on("end", () => {
      const out = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
      let at = 0;
      for (const c of chunks) {
        out.set(c, at);
        at += c.length;
      }
      resolve(out);
    });
  });
}

const leftPt = (input: PdfInput) => input.layout.margins.leftIn * PT_PER_INCH;
/** The right edge of the 60 column text area: 7.5 inches on both paper sizes. */
const rightPt = (input: PdfInput) => leftPt(input) + 60 * COLUMN_PT;
const baselineOf = (input: PdfInput, y: number) => input.layout.margins.topIn * PT_PER_INCH + y * LINE_PT + BASELINE_PT;

/** Courier has bold and italic faces. The Noto fonts are kept regular. */
function fontFor(script: Script, marks: readonly Mark[]): FontName {
  if (script !== "latin") return script;
  const bold = marks.includes("bold");
  const italic = marks.includes("italic");
  return bold && italic ? "latinBoldItalic" : bold ? "latinBold" : italic ? "latinItalic" : "latin";
}

/** Draws text that may mix Latin and Indian scripts, each run in its own font. Returns where it ended. */
function drawRuns(doc: Doc, text: string, x: number, baseline: number, marks: readonly Mark[] = []): number {
  let at = x;
  for (const run of splitScripts(text)) {
    doc.font(fontFor(run.script, marks)).fontSize(FONT_SIZE_PT);
    doc.text(run.text, at, baseline, { baseline: "alphabetic", lineBreak: false });
    at += widthOf(doc, run.script, run.text);
  }
  if (marks.includes("underline") && at > x) {
    doc.moveTo(x, baseline + 2).lineTo(at, baseline + 2).lineWidth(0.6).stroke();
  }
  return at;
}

// Latin text is set on the Courier grid, one column per character, the same
// count the layout engine wraps with. Indian scripts are measured by the font.
function widthOf(doc: Doc, script: Script, text: string): number {
  if (script === "latin") return columns(text) * COLUMN_PT;
  doc.font(script).fontSize(FONT_SIZE_PT);
  return doc.widthOfString(text);
}

function textWidth(doc: Doc, text: string): number {
  return splitScripts(text).reduce((sum, run) => sum + widthOf(doc, run.script, run.text), 0);
}

function drawLine(doc: Doc, line: PageLine, input: PdfInput, style: LineStyler): void {
  const baseline = baselineOf(input, line.y);
  const start = leftPt(input) + line.indent * COLUMN_PT;
  let x = line.align === "right" ? start + line.width * COLUMN_PT - textWidth(doc, line.text) : start;
  for (const segment of style(line)) x = drawRuns(doc, segment.text, x, baseline, segment.marks);

  if (line.sceneNumber && input.sceneNumbers !== "off") {
    const label = line.sceneNumber;
    // Left number ends a little before the margin; right number sits past the text area.
    drawRuns(doc, label, leftPt(input) - (columns(label) + 4) * COLUMN_PT, baseline);
    if (input.sceneNumbers === "both") drawRuns(doc, label, rightPt(input) + 3 * COLUMN_PT, baseline);
  }
}

type LineStyler = ReturnType<typeof makeLineStyler>;

function drawPage(doc: Doc, page: Page, input: PdfInput, style: LineStyler): void {
  doc.addPage();
  // Page numbers start on page 2, top right, half an inch from the top.
  if (page.number >= 2) {
    const label = `${page.number}.`;
    drawRuns(doc, label, rightPt(input) - textWidth(doc, label), PT_PER_INCH / 2 + BASELINE_PT);
  }
  for (const line of page.lines) drawLine(doc, line, input, style);
}

// The same arrangement as the title page preview: title, credit and authors
// centred a third of the way down, draft and contact details bottom left.
function drawTitlePage(doc: Doc, input: PdfInput): void {
  doc.addPage();
  const tp = input.titlePage;
  const centre = (leftPt(input) + rightPt(input)) / 2;
  const top = input.layout.margins.topIn * PT_PER_INCH;
  let y = top + 3 * PT_PER_INCH;

  const centred = (text: string, underline = false) => {
    for (const row of wrapText(text, 60)) {
      const width = textWidth(doc, row);
      drawRuns(doc, row, centre - width / 2, y + BASELINE_PT);
      if (underline) {
        doc
          .moveTo(centre - width / 2, y + BASELINE_PT + 2)
          .lineTo(centre + width / 2, y + BASELINE_PT + 2)
          .lineWidth(0.6)
          .stroke();
      }
      y += LINE_PT;
    }
  };

  centred((tp.title ?? "").toLocaleUpperCase(), true);
  y += LINE_PT;
  if (tp.credit) centred(tp.credit);
  y += LINE_PT;
  for (const author of tp.authors) centred(author);
  if (tp.source) {
    y += LINE_PT;
    for (const row of tp.source.split("\n")) centred(row);
  }

  const bottom = [tp.draftLabel, tp.draftDate].filter((s): s is string => Boolean(s));
  if (tp.contact) bottom.push("", ...tp.contact.split("\n"));
  const bottomEdge = (input.layout.paper.heightIn - input.layout.margins.bottomIn) * PT_PER_INCH;
  bottom.forEach((row, i) => {
    const rowTop = bottomEdge - (bottom.length - i) * LINE_PT;
    drawRuns(doc, row, leftPt(input), rowTop + BASELINE_PT);
  });
}
