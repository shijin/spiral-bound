import { makeFontMeasure, type ScriptFonts } from "../core/layout/fontMeasure";
import { PAGE_LAYOUTS, type PageSpecId } from "../core/layout/pageSpec";
import { paginate, type Page } from "../core/layout/paginate";
import type { ScreenplayElement } from "../core/model/screenplay";
import { monospaceMeasure } from "../core/layout/wrap";

// What the layout worker does, kept apart from the worker plumbing so it
// can be tested directly.

export type LayoutRequest = {
  id: number;
  elements: ScreenplayElement[];
  spec: PageSpecId;
  showMoreContinued: boolean;
  sceneNumbers: boolean;
};

export type LayoutResult = {
  id: number;
  pages: Page[];
  /** False if the Indic fonts could not load and letters were counted instead. */
  measuredWithFonts: boolean;
  ms: number;
};

export function createLayoutEngine(fonts: ScriptFonts | null) {
  // One measure for the life of the worker, so its word cache stays warm.
  const measure = fonts ? makeFontMeasure(fonts) : monospaceMeasure;
  return (req: LayoutRequest): LayoutResult => {
    const start = performance.now();
    const pages = paginate(req.elements, PAGE_LAYOUTS[req.spec], {
      measure,
      showMoreContinued: req.showMoreContinued,
      sceneNumbers: req.sceneNumbers,
    });
    return { id: req.id, pages, measuredWithFonts: fonts !== null, ms: performance.now() - start };
  };
}
