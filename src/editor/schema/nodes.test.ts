import { describe, expect, it } from "vitest";
import { getSchema } from "@tiptap/core";
import { ELEMENT_TYPES } from "../../core/model/screenplay";
import { screenplaySchemaExtensions } from "./nodes";

const schema = getSchema(screenplaySchemaExtensions);

describe("screenplay editor schema", () => {
  it("has a node for every element type in the file format", () => {
    for (const type of ELEMENT_TYPES) {
      expect(schema.nodes[type], type).toBeDefined();
    }
  });

  it("has no generic paragraph node", () => {
    expect(schema.nodes.paragraph).toBeUndefined();
  });

  it("accepts a document made only of screenplay elements", () => {
    const doc = schema.nodeFromJSON({
      type: "doc",
      content: [
        { type: "sceneHeading", attrs: { id: "a", sceneNumber: "12A" }, content: [{ type: "text", text: "INT. HOUSE - DAY" }] },
        { type: "action", attrs: { id: "b" } },
      ],
    });
    expect(() => doc.check()).not.toThrow();
    expect(doc.firstChild?.attrs.sceneNumber).toBe("12A");
  });

  it("rejects an empty document", () => {
    const doc = schema.nodeFromJSON({ type: "doc", content: [] });
    expect(() => doc.check()).toThrow();
  });
});
