import { describe, expect, it } from "vitest";
import { getSchema } from "@tiptap/core";
import { ELEMENT_TYPES, MARKS, type ScreenplayElement } from "../../core/model/screenplay";
import { screenplaySchemaExtensions } from "../schema/nodes";
import { fromEditorDoc, toEditorDoc } from "./convert";

// Goes all the way through the real editor schema, not just our JSON,
// so a mark or attribute the editor drops would show up here.
const schema = getSchema(screenplaySchemaExtensions);

function throughEditor(elements: ScreenplayElement[]) {
  const node = schema.nodeFromJSON(toEditorDoc(elements));
  node.check();
  return fromEditorDoc(node.toJSON());
}

describe("round trip through the editor schema", () => {
  it("every mark in the file format exists in the editor", () => {
    for (const mark of MARKS) expect(schema.marks[mark], mark).toBeDefined();
  });

  it("keeps every element type, mark, scene number and Indic text", () => {
    const elements: ScreenplayElement[] = [
      ...ELEMENT_TYPES.map((type, i) => ({ id: `t${i}`, type, content: [{ text: `${type} line` }] })),
      { id: "s1", type: "sceneHeading", content: [{ text: "EXT. JETTY - NIGHT" }], sceneNumber: "12A" },
      {
        id: "m1",
        type: "action",
        content: [
          { text: "plain " },
          { text: "bold", marks: ["bold"] },
          { text: " both", marks: ["bold", "italic"] },
          { text: " under", marks: ["underline"] },
        ],
      },
      { id: "ml", type: "dialogue", content: [{ text: "ക്ഷമിക്കണം, ഞാൻ പറഞ്ഞത് നീ തെറ്റിദ്ധരിച്ചു." }] },
      { id: "ta", type: "dialogue", content: [{ text: "நேற்று நடந்ததை நீ மறந்துவிட்டாயா?" }] },
      { id: "hi", type: "dialogue", content: [{ text: "श्रद्धा रखो, सच एक दिन सामने आएगा।" }] },
      { id: "em", type: "action", content: [] },
    ];
    const back = throughEditor(elements);
    expect(back.problems).toEqual([]);
    expect(back.elements).toEqual(elements);
  });
});
