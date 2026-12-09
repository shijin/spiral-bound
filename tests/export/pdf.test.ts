import { readFileSync } from "node:fs";
import * as fontkit from "fontkit";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { beforeAll, describe, expect, it } from "vitest";
import type { ShapingFont } from "../../src/core/layout/fontMeasure";
import { PAGE_LAYOUTS } from "../../src/core/layout/pageSpec";
import type { Page } from "../../src/core/layout/paginate";
import { makeLongScript } from "../../src/features/dev/longScript";
import { renderPdf, type PdfFonts } from "../../src/features/export/drawPdf";
import { createLayoutEngine } from "../../src/workers/layoutEngine";

// Draws the feature-length filler script to a PDF, reads it back with
// pdf.js, and checks it has the engine's pages with lines where the engine
// put them.

const bytesOf = (file: string) => new Uint8Array(readFileSync(new URL(`../../public/fonts/${file}`, import.meta.url)));
const fonts: PdfFonts = {
  latin: bytesOf("CourierPrime-Regular.ttf"),
  latinBold: bytesOf("CourierPrime-Bold.ttf"),
  latinItalic: bytesOf("CourierPrime-Italic.ttf"),
  latinBoldItalic: bytesOf("CourierPrime-BoldItalic.ttf"),
  malayalam: bytesOf("NotoSansMalayalam-Regular.ttf"),
  tamil: bytesOf("NotoSansTamil-Regular.ttf"),
  devanagari: bytesOf("NotoSansDevanagari-Regular.ttf"),
};
const shaping = (bytes: Uint8Array) => fontkit.create(bytes) as ShapingFont;

type TextItem = { str: string; transform: number[] };

let pages: Page[];
let pdf: Awaited<ReturnType<typeof getDocument>["promise"]>;
let pdfBytes: Uint8Array;

async function itemsOn(pageNumber: number): Promise<TextItem[]> {
  const page = await pdf.getPage(pageNumber);
  const content = await page.getTextContent();
  return (content.items as TextItem[]).filter((i) => i.str.trim() !== "");
}

beforeAll(async () => {
  const run = createLayoutEngine({
    malayalam: shaping(fonts.malayalam),
    tamil: shaping(fonts.tamil),
    devanagari: shaping(fonts.devanagari),
  });
  const elements = makeLongScript();
  pages = run({ id: 1, elements, spec: "us-letter", showMoreContinued: true, sceneNumbers: false }).pages;
  pdfBytes = await renderPdf(
    {
      pages,
      elements,
      layout: PAGE_LAYOUTS["us-letter"],
      titlePage: { title: "Speed test", credit: "Written by", authors: ["A. Student"] },
      sceneNumbers: "off",
      title: "Speed test",
      createdAt: "2026-12-07T09:00:00.000Z",
    },
    fonts,
  );
  pdf = await getDocument({ data: pdfBytes.slice(), useSystemFonts: false, isEvalSupported: false }).promise;
}, 60_000);

describe("PDF export", () => {
  it("is a PDF with a title page plus every engine page", () => {
    expect(new TextDecoder().decode(pdfBytes.slice(0, 5))).toBe("%PDF-");
    expect(pages.length).toBe(135);
    expect(pdf.numPages).toBe(pages.length + 1);
  });

  it("puts the title page first", async () => {
    const text = (await itemsOn(1)).map((i) => i.str).join(" ");
    expect(text).toContain("SPEED TEST");
    expect(text).toContain("A. Student");
  });

  it("draws each line at the engine's position", async () => {
    const page = pages[9]!;
    const items = await itemsOn(11);
    const heightPt = 11 * 72;
    const checked = page.lines.filter((l) => /^[\x20-\x7E]+$/.test(l.text) && l.align === "left");
    expect(checked.length).toBeGreaterThan(20);
    for (const line of page.lines.filter((l) => /^[\x20-\x7E]+$/.test(l.text) && l.align === "left")) {
      const x = 1.5 * 72 + line.indent * 7.2;
      const baseline = heightPt - (72 + line.y * 12 + 8.637);
      // The filler repeats lines, so match on text and position together.
      const match = items.find(
        (i) =>
          i.str.trim() === line.text.trim() &&
          Math.abs(i.transform[4]! - x) < 0.5 &&
          Math.abs(i.transform[5]! - baseline) < 0.5,
      );
      expect(match, `${line.text} at line ${line.y}`).toBeDefined();
    }
  });

  it("numbers pages from page 2, top right", async () => {
    const items = await itemsOn(3);
    const number = items.find((i) => i.str === "2.");
    expect(number).toBeDefined();
    expect(number!.transform[4] + 2 * 7.2).toBeCloseTo(7.5 * 72, 0);
    expect((await itemsOn(2)).some((i) => i.str === "1.")).toBe(false);
  });

  it("embeds the fonts instead of relying on the reader's computer", async () => {
    const raw = new TextDecoder("latin1").decode(pdfBytes);
    expect(raw).toMatch(/CourierPrime/);
    expect(raw).toMatch(/NotoSansMalayalam/);
  });

  it("prints bold and italic in Courier's own bold and italic faces", async () => {
    const elements = [
      { id: "a", type: "action" as const, content: [{ text: "She " }, { text: "never", marks: ["bold" as const] }, { text: " looks back." }] },
    ];
    const one = createLayoutEngine(null)({ id: 2, elements, spec: "us-letter", showMoreContinued: true, sceneNumbers: false });
    const styled = await renderPdf(
      {
        pages: one.pages,
        elements,
        layout: PAGE_LAYOUTS["us-letter"],
        titlePage: { authors: [] },
        sceneNumbers: "off",
        title: "x",
        createdAt: "2026-12-07T09:00:00.000Z",
      },
      fonts,
    );
    const raw = new TextDecoder("latin1").decode(styled);
    expect(raw).toMatch(/CourierPrime-Bold/);
    expect(raw).not.toMatch(/CourierPrime-Italic/);
    // The plain script above uses no bold at all.
    expect(new TextDecoder("latin1").decode(pdfBytes)).not.toMatch(/CourierPrime-Bold/);
  });

  it("prints on A4 paper with every page and the Indian scripts in it", async () => {
    const elements = makeLongScript(20);
    const a4 = createLayoutEngine({
      malayalam: shaping(fonts.malayalam),
      tamil: shaping(fonts.tamil),
      devanagari: shaping(fonts.devanagari),
    })({ id: 3, elements, spec: "a4", showMoreContinued: true, sceneNumbers: true }).pages;
    const bytes = await renderPdf(
      {
        pages: a4,
        elements,
        layout: PAGE_LAYOUTS.a4,
        titlePage: { authors: [] },
        sceneNumbers: "both",
        title: "A4",
        createdAt: "2026-12-07T09:00:00.000Z",
      },
      fonts,
    );
    const doc = await getDocument({ data: bytes.slice(), useSystemFonts: false, isEvalSupported: false }).promise;
    // No title page here, so one PDF page per engine page.
    expect(doc.numPages).toBe(a4.length);
    const first = await doc.getPage(1);
    const [, , width, height] = first.view;
    expect(Math.round(width!)).toBe(595);
    expect(Math.round(height!)).toBe(842);
    const raw = new TextDecoder("latin1").decode(bytes);
    for (const font of ["NotoSansMalayalam", "NotoSansTamil", "NotoSansDevanagari"]) expect(raw).toMatch(new RegExp(font));
    // Every line sits inside the paper, left and right.
    for (let n = 1; n <= doc.numPages; n++) {
      const items = ((await (await doc.getPage(n)).getTextContent()).items as TextItem[]).filter((i) => i.str.trim());
      for (const item of items) {
        expect(item.transform[4]!).toBeGreaterThanOrEqual(0);
        expect(item.transform[4]!).toBeLessThan(width!);
      }
    }
  });
});
