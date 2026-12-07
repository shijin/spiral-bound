import { describe, expect, it } from "vitest";
import { getSchema } from "@tiptap/core";
import type { ScreenplayElement } from "../../core/model/screenplay";
import { screenplaySchemaExtensions } from "../schema/nodes";
import { fromEditorDoc, toEditorDoc } from "./convert";

const elements: ScreenplayElement[] = [
  { id: "e1", type: "sceneHeading", content: [{ text: "INT. HOUSE - DAY" }], sceneNumber: "12A" },
  { id: "e2", type: "action", content: [{ text: "Rain. " }, { text: "Hard", marks: ["bold"] }, { text: " rain." }] },
  { id: "e3", type: "character", content: [{ text: "ARJUN" }] },
  { id: "e4", type: "dialogue", content: [{ text: "ക്ഷമിക്കണം." }] },
  { id: "e5", type: "action", content: [] },
];

describe("editor conversion", () => {
  it("round trips elements unchanged", () => {
    const back = fromEditorDoc(toEditorDoc(elements));
    expect(back.problems).toEqual([]);
    expect(back.elements).toEqual(elements);
  });

  it("produces a document the editor schema accepts", () => {
    const schema = getSchema(screenplaySchemaExtensions);
    const doc = schema.nodeFromJSON(toEditorDoc(elements.map((e) => ({ ...e, content: e.content.map((r) => ({ text: r.text })) }))));
    expect(() => doc.check()).not.toThrow();
  });

  it("merges neighbouring runs with the same marks", () => {
    const back = fromEditorDoc({
      type: "doc",
      content: [{ type: "action", attrs: { id: "x" }, content: [
        { type: "text", text: "a", marks: [{ type: "italic" }, { type: "bold" }] },
        { type: "text", text: "b", marks: [{ type: "bold" }, { type: "italic" }] },
        { type: "text", text: "c" },
      ] }],
    });
    expect(back.elements[0]?.content).toEqual([
      { text: "ab", marks: ["bold", "italic"] },
      { text: "c" },
    ]);
  });

  it("reports nodes that are not screenplay elements", () => {
    const back = fromEditorDoc({ type: "doc", content: [{ type: "paragraph" }] });
    expect(back.problems).toEqual([{ kind: "unknown-node", nodeType: "paragraph" }]);
    expect(back.elements).toEqual([]);
  });
});
