import * as fontkit from "fontkit";
import type { ShapingFont } from "../core/layout/fontMeasure";
import { PAGE_LAYOUTS, type PageSpecId } from "../core/layout/pageSpec";
import type { SceneNumberMode } from "../core/model/project";
import type { ScreenplayElement, TitlePage } from "../core/model/screenplay";
import { renderPdf, type PdfFonts } from "../features/export/drawPdf";
import { createLayoutEngine } from "./layoutEngine";

// Makes the PDF away from the page, so a long script never freezes typing.
// It lays the script out with the same engine and fonts as the screen, then
// draws those pages.

export type PdfRequest = {
  elements: ScreenplayElement[];
  titlePage: TitlePage;
  spec: PageSpecId;
  sceneNumbers: SceneNumberMode;
  showMoreContinued: boolean;
  title: string;
  createdAt: string;
};

export type PdfResponse = { ok: true; bytes: Uint8Array<ArrayBuffer>; pageCount: number } | { ok: false; message: string };

type WorkerScope = {
  onmessage: ((e: MessageEvent<PdfRequest>) => void) | null;
  postMessage(message: PdfResponse, transfer?: Transferable[]): void;
};
const scope = self as unknown as WorkerScope;

async function fontBytes(file: string): Promise<Uint8Array> {
  const res = await fetch(`${import.meta.env.BASE_URL}fonts/${file}`);
  if (!res.ok) throw new Error(`The font ${file} could not be loaded (${res.status}).`);
  return new Uint8Array(await res.arrayBuffer());
}

async function loadFonts(): Promise<PdfFonts> {
  const [latin, latinBold, latinItalic, latinBoldItalic, malayalam, tamil, devanagari] = await Promise.all([
    fontBytes("CourierPrime-Regular.ttf"),
    fontBytes("CourierPrime-Bold.ttf"),
    fontBytes("CourierPrime-Italic.ttf"),
    fontBytes("CourierPrime-BoldItalic.ttf"),
    fontBytes("NotoSansMalayalam-Regular.ttf"),
    fontBytes("NotoSansTamil-Regular.ttf"),
    fontBytes("NotoSansDevanagari-Regular.ttf"),
  ]);
  return { latin, latinBold, latinItalic, latinBoldItalic, malayalam, tamil, devanagari };
}

const shaping = (bytes: Uint8Array) => fontkit.create(bytes) as ShapingFont;

scope.onmessage = async (e) => {
  try {
    const req = e.data;
    // Unlike the screen, the PDF never falls back to counting letters: a PDF
    // without its fonts would print wrongly, so it is better to say so.
    const fonts = await loadFonts();
    const run = createLayoutEngine({
      malayalam: shaping(fonts.malayalam),
      tamil: shaping(fonts.tamil),
      devanagari: shaping(fonts.devanagari),
    });
    const { pages } = run({
      id: 0,
      elements: req.elements,
      spec: req.spec,
      showMoreContinued: req.showMoreContinued,
      sceneNumbers: req.sceneNumbers !== "off",
    });
    const drawn = await renderPdf(
      {
        pages,
        elements: req.elements,
        layout: PAGE_LAYOUTS[req.spec],
        titlePage: req.titlePage,
        sceneNumbers: req.sceneNumbers,
        title: req.title,
        createdAt: req.createdAt,
      },
      fonts,
    );
    const bytes = new Uint8Array(drawn);
    scope.postMessage({ ok: true, bytes, pageCount: pages.length }, [bytes.buffer]);
  } catch (error) {
    scope.postMessage({ ok: false, message: error instanceof Error ? error.message : String(error) });
  }
};
