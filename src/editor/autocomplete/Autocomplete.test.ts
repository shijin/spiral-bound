import { describe, expect, it } from "vitest";
import { getSchema } from "@tiptap/core";
import { EditorState, TextSelection } from "@tiptap/pm/state";
import { screenplaySchemaExtensions } from "../schema/nodes";
import { acceptSuggestion, autocompleteKey, autocompletePlugin } from "./Autocomplete";

const schema = getSchema(screenplaySchemaExtensions);

function typingCue(text: string): EditorState {
  const doc = schema.nodeFromJSON({
    type: "doc",
    content: [
      { type: "character", attrs: { id: "a" }, content: [{ type: "text", text: "MEERA" }] },
      { type: "dialogue", attrs: { id: "b" }, content: [{ type: "text", text: "Hello." }] },
      { type: "character", attrs: { id: "c" }, content: [{ type: "text", text }] },
    ],
  });
  const end = doc.content.size - 1;
  return EditorState.create({ doc, plugins: [autocompletePlugin()], selection: TextSelection.create(doc, end) });
}

describe("autocomplete in the editor", () => {
  it("opens with MEERA (CONT'D) while typing ME after Meera spoke, and picking it fills the line", () => {
    let s = typingCue("ME");
    expect(autocompleteKey.getState(s)?.items).toEqual(["MEERA (CONT'D)"]);
    acceptSuggestion()(s, (tr) => (s = s.apply(tr)));
    expect(s.doc.lastChild?.textContent).toBe("MEERA (CONT'D)");
    expect(s.doc.lastChild?.attrs.id).toBe("c");
  });

  it("stays closed after Escape until the text changes", () => {
    let s = typingCue("ME");
    s = s.apply(s.tr.setMeta(autocompleteKey, { dismiss: true }));
    expect(autocompleteKey.getState(s)?.items).toEqual([]);
    s = s.apply(s.tr.insertText("E"));
    expect(autocompleteKey.getState(s)?.items).toEqual(["MEERA (CONT'D)"]);
  });
});
