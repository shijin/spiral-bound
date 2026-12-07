import * as fontkit from "fontkit";
import type { ScriptFonts, ShapingFont } from "../core/layout/fontMeasure";
import { createLayoutEngine, type LayoutRequest, type LayoutResult } from "./layoutEngine";

// Runs page layout off the main thread, so typing never waits for it.
// Fonts are fetched once from public/fonts (cached for offline use by the
// service worker), the same files the PDF embeds.

type WorkerScope = {
  onmessage: ((e: MessageEvent<LayoutRequest>) => void) | null;
  postMessage(message: LayoutResult): void;
};
const scope = self as unknown as WorkerScope;

async function loadFont(file: string): Promise<ShapingFont> {
  const res = await fetch(`${import.meta.env.BASE_URL}fonts/${file}`);
  if (!res.ok) throw new Error(`${file}: ${res.status}`);
  return fontkit.create(new Uint8Array(await res.arrayBuffer())) as ShapingFont;
}

async function loadFonts(): Promise<ScriptFonts | null> {
  try {
    const [malayalam, tamil, devanagari] = await Promise.all([
      loadFont("NotoSansMalayalam-Regular.ttf"),
      loadFont("NotoSansTamil-Regular.ttf"),
      loadFont("NotoSansDevanagari-Regular.ttf"),
    ]);
    return { malayalam, tamil, devanagari };
  } catch (e) {
    // Layout still works by counting letters; Indic lines may wrap a little
    // differently from print until the fonts load.
    console.warn("Layout fonts did not load", e);
    return null;
  }
}

const engine = loadFonts().then(createLayoutEngine);

scope.onmessage = (e) => {
  void engine.then((run) => scope.postMessage(run(e.data)));
};
