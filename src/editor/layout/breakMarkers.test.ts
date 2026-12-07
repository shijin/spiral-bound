import { describe, expect, it } from "vitest";
import { getSchema } from "@tiptap/core";
import { PAGE_LAYOUTS } from "../../core/layout/pageSpec";
import { paginate } from "../../core/layout/paginate";
import type { ElementType, ScreenplayElement } from "../../core/model/screenplay";
import { toEditorDoc } from "../convert/convert";
import { screenplaySchemaExtensions } from "../schema/nodes";
import { breakMarkers, offsetOfLine } from "./breakMarkers";
import { buildDecorations } from "./PageBreaks";

const letter = PAGE_LAYOUTS["us-letter"];
const words = (n: number) =>
  Array.from({ length: n }, (_, i) => ["rain", "falls", "on", "the", "old", "jetty", "again."][i % 7]).join(" ");
const el = (id: string, type: ElementType, text: string): ScreenplayElement => ({ id, type, content: [{ text }] });

const actions = (n: number) => Array.from({ length: n }, (_, i) => el(`a${i}`, "action", `Line ${i}.`));

describe("break markers", () => {
  it("puts a break before the element that starts each page", () => {
    const pages = paginate(actions(60), letter);
    const markers = breakMarkers(pages, letter.linesPerPage);
    expect(markers.map((m) => [m.pageNumber, m.elementId, m.lineIndex])).toEqual([
      [2, "a27", 0],
      [3, "a54", 0],
    ]);
    // 27 actions use lines 0 to 52, leaving one blank line at the bottom.
    expect(markers[0]?.blankLinesBefore).toBe(1);
  });

  it("finds the line inside an action paragraph that runs over", () => {
    const script = [...actions(20), el("big", "action", words(300))];
    const markers = breakMarkers(paginate(script, letter), letter.linesPerPage);
    const m = markers[0];
    expect(m?.elementId).toBe("big");
    expect(m?.lineIndex).toBe(m?.linesBefore.length);
    expect(m?.lineIndex).toBeGreaterThan(1);
  });

  it("marks (MORE) and the repeated name when a speech runs over", () => {
    const script = [...actions(20), el("c", "character", "meera"), el("d", "dialogue", words(260))];
    const markers = breakMarkers(paginate(script, letter), letter.linesPerPage);
    expect(markers[0]).toMatchObject({ elementId: "d", more: true, continuedCue: "MEERA (CONT'D)" });
  });
});

describe("offset of a printed line", () => {
  it("walks the printed lines through the text", () => {
    const text = "Rain falls on the old jetty again.";
    expect(offsetOfLine(text, ["Rain falls on", "the old jetty"], 1)).toBe(14);
    expect(offsetOfLine(text, ["Rain falls on", "the old jetty"], 2)).toBe(28);
  });

  it("copes with extra spaces the wrapping dropped", () => {
    expect(offsetOfLine("Rain   falls", ["Rain"], 1)).toBe(7);
  });
});

describe("page break decorations", () => {
  const schema = getSchema(screenplaySchemaExtensions);

  it("places one widget per break, inside the paragraph when it is split", () => {
    const script = [...actions(20), el("big", "action", words(300))];
    const doc = schema.nodeFromJSON(toEditorDoc(script));
    const markers = breakMarkers(paginate(script, letter), letter.linesPerPage);
    const found = buildDecorations(doc, markers).find();
    expect(found).toHaveLength(markers.length);
    // The widget sits inside "big", not before it.
    let bigPos = 0;
    doc.forEach((n, pos) => {
      if (n.attrs.id === "big") bigPos = pos;
    });
    expect(found[0]?.from).toBeGreaterThan(bigPos + 1);
  });

  it("skips breaks for elements that no longer exist", () => {
    const doc = schema.nodeFromJSON(toEditorDoc(actions(3)));
    const set = buildDecorations(doc, [
      { pageNumber: 2, elementId: "gone", lineIndex: 0, linesBefore: [], blankLinesBefore: 0, continuedCue: null, more: false },
    ]);
    expect(set.find()).toHaveLength(0);
  });
});
