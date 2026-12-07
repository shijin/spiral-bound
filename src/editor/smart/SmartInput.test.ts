import { describe, expect, it } from "vitest";
import { getSchema } from "@tiptap/core";
import { history, undo } from "@tiptap/pm/history";
import { EditorState, TextSelection } from "@tiptap/pm/state";
import type { ElementType } from "../../core/model/screenplay";
import { screenplaySchemaExtensions } from "../schema/nodes";
import { smartTypeFor } from "./rules";
import { smartInput } from "./SmartInput";

describe("smart input rules", () => {
  it.each([
    ["INT.", "sceneHeading"],
    ["ext.", "sceneHeading"],
    ["I/E.", "sceneHeading"],
    ["INT./EXT.", "sceneHeading"],
    ["CUT TO:", "transition"],
    ["SMASH CUT TO:", "transition"],
  ] as const)("action %s becomes %s", (text, expected) => {
    expect(smartTypeFor("action", text)).toBe(expected);
  });

  it.each(["INTO.", "Interior.", "Cut to:", "He walks to:", "INT"])("action %s stays action", (text) => {
    expect(smartTypeFor("action", text)).toBeNull();
  });

  it("an opening bracket on an empty dialogue line becomes a parenthetical", () => {
    expect(smartTypeFor("dialogue", "(")).toBe("parenthetical");
    expect(smartTypeFor("dialogue", "Well (")).toBeNull();
    expect(smartTypeFor("action", "(")).toBeNull();
  });
});

const schema = getSchema(screenplaySchemaExtensions);

function stateWith(type: ElementType, text: string): EditorState {
  const doc = schema.nodeFromJSON({
    type: "doc",
    content: [{ type, attrs: { id: "x" }, ...(text ? { content: [{ type: "text", text }] } : {}) }],
  });
  const s = EditorState.create({ doc, plugins: [history()] });
  return s.apply(s.tr.setSelection(TextSelection.create(doc, 1 + text.length)));
}

function type(state: EditorState, text: string): EditorState {
  let s = state;
  const { from, to } = s.selection;
  const handled = smartInput(s, from, to, text, (tr) => (s = s.apply(tr)), () => s);
  if (!handled) s = s.apply(s.tr.insertText(text, from, to));
  return s;
}

describe("smart input in the editor", () => {
  it("turns INT. into a scene heading, keeping the id and text", () => {
    const s = type(stateWith("action", "INT"), ".");
    expect(s.doc.firstChild?.type.name).toBe("sceneHeading");
    expect(s.doc.firstChild?.textContent).toBe("INT.");
    expect(s.doc.firstChild?.attrs.id).toBe("x");
  });

  it("one undo reverts the guess and keeps what was typed", () => {
    let s = type(stateWith("action", "INT"), ".");
    undo(s, (tr) => (s = s.apply(tr)));
    expect(s.doc.firstChild?.type.name).toBe("action");
    expect(s.doc.firstChild?.textContent).toBe("INT.");
  });

  it("does nothing when typing in the middle of a line", () => {
    let s = stateWith("action", "INTxyz");
    s = s.apply(s.tr.setSelection(TextSelection.create(s.doc, 4)));
    s = type(s, ".");
    expect(s.doc.firstChild?.type.name).toBe("action");
  });
});
