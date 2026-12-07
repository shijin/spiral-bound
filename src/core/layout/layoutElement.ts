import type { ScreenplayElement } from "../model/screenplay";
import type { ElementLayout, PageLayout } from "./pageSpec";
import { monospaceMeasure, wrapText, type Measure } from "./wrap";

export type LaidOutElement = {
  id: string;
  type: ScreenplayElement["type"];
  /** The element's text broken into printed lines, capitals applied. */
  lines: string[];
  layout: ElementLayout;
};

/** Wraps one element for the given page layout. */
export function layoutElement(
  element: ScreenplayElement,
  page: PageLayout,
  measure: Measure = monospaceMeasure,
): LaidOutElement {
  const layout = page.elements[element.type];
  const raw = element.content.map((run) => run.text).join("");
  // Capitals are a display rule; the file keeps what the writer typed.
  const text = layout.uppercase ? raw.toLocaleUpperCase() : raw;
  return { id: element.id, type: element.type, lines: wrapText(text, layout.width, measure), layout };
}
