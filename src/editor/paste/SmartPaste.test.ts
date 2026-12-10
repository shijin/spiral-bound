import { describe, expect, it } from "vitest";
import { getSchema } from "@tiptap/core";
import { Fragment, Slice } from "@tiptap/pm/model";
import { EditorState, TextSelection } from "@tiptap/pm/state";
import { screenplaySchemaExtensions } from "../schema/nodes";
import { pastedLines, planPaste, smartPaste } from "./SmartPaste";

const schema = getSchema(screenplaySchemaExtensions);

function stateWith(type: string, text: string): EditorState {
  const doc = schema.nodeFromJSON({
    type: "doc",
    content: [
      { type: "action", attrs: { id: "a" }, content: [{ type: "text", text: "Before." }] },
      { type, attrs: { id: "b" }, content: text ? [{ type: "text", text }] : [] },
    ],
  });
  return EditorState.create({ doc, selection: TextSelection.create(doc, doc.content.size - 1) });
}

/** What the editor makes of outside text: one action line per line. */
function outside(...lines: string[]): Slice {
  return new Slice(Fragment.from(lines.map((l) => schema.nodes.action!.create({ id: null }, schema.text(l)))), 0, 0);
}

function lines(state: EditorState) {
  const out: [string, string][] = [];
  state.doc.forEach((n) => out.push([n.type.name, n.textContent]));
  return out;
}

describe("planning a paste", () => {
  it("tidies lines and drops empty ones", () => {
    expect(pastedLines("  INT.\tHOUSE  - NIGHT \n\n Rain. ")).toEqual(["INT. HOUSE - NIGHT", "Rain."]);
  });

  it("joins a speech, splits the rest", () => {
    expect(planPaste("dialogue", ["Till then, we'll keep him in our", "custody."])).toEqual({ here: "Till then, we'll keep him in our custody.", after: [] });
    expect(planPaste("character", ["SHEKHAR", "You'll have to come", "tomorrow."])).toEqual({ here: "SHEKHAR", after: [{ type: "dialogue", text: "You'll have to come tomorrow." }] });
    expect(planPaste("sceneHeading", ["INT. POLICE STATION - DAY", "Fans whirr."])).toEqual({ here: "INT. POLICE STATION - DAY", after: [{ type: "action", text: "Fans whirr." }] });
    expect(planPaste("action", [])).toBeNull();
  });
});

describe("pasting from outside", () => {
  it("a heading pasted into a new heading stays a heading", () => {
    const s = stateWith("sceneHeading", "");
    const tr = smartPaste(s, outside("INT. POLICE STATION - DAY"), "<p>INT. POLICE STATION - DAY</p>");
    expect(lines(s.apply(tr!))).toEqual([["action", "Before."], ["sceneHeading", "INT. POLICE STATION - DAY"]]);
  });

  it("a speech pasted into dialogue stays dialogue, as one line", () => {
    const s = stateWith("dialogue", "");
    const tr = smartPaste(s, outside("Till then, we'll keep him in our", "custody."), "");
    expect(lines(s.apply(tr!))).toEqual([["action", "Before."], ["dialogue", "Till then, we'll keep him in our custody."]]);
  });

  it("extra lines after a heading become action, with the cursor at the end", () => {
    const s = stateWith("sceneHeading", "");
    const next = s.apply(smartPaste(s, outside("EXT. ROAD - NIGHT", "A jeep waits."), "")!);
    expect(lines(next)).toEqual([["action", "Before."], ["sceneHeading", "EXT. ROAD - NIGHT"], ["action", "A jeep waits."]]);
    expect(next.selection.$from.parent.textContent).toBe("A jeep waits.");
    expect(next.selection.$from.parentOffset).toBe("A jeep waits.".length);
  });

  it("leaves elements copied inside the app to the editor", () => {
    const s = stateWith("dialogue", "");
    expect(smartPaste(s, outside("x"), '<p data-type="dialogue" class="sp-el sp-dialogue">x</p>')).toBeNull();
  });
});
