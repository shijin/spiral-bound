import { describe, expect, it } from "vitest";
import { getSchema } from "@tiptap/core";
import { EditorState, TextSelection, type Command } from "@tiptap/pm/state";
import type { ElementType } from "../../core/model/screenplay";
import { screenplaySchemaExtensions } from "../schema/nodes";
import { addOrSetElement, continueSpeech, enterElement, setElementType } from "./commands";
import { NEXT_ON_TAB } from "./flow";

const schema = getSchema(screenplaySchemaExtensions);

type Line = [ElementType, string, string];

// Builds a state with the cursor at `offset` inside element number `index`.
function stateOf(lines: Line[], index: number, offset: number): EditorState {
  const doc = schema.nodeFromJSON({
    type: "doc",
    content: lines.map(([type, id, text]) => ({
      type,
      attrs: { id },
      ...(text ? { content: [{ type: "text", text }] } : {}),
    })),
  });
  let pos = 0;
  for (let i = 0; i < index; i++) pos += doc.child(i).nodeSize;
  const state = EditorState.create({ doc });
  return state.apply(state.tr.setSelection(TextSelection.create(doc, pos + 1 + offset)));
}

function run(state: EditorState, command: Command): EditorState {
  let next = state;
  const handled = command(state, (tr) => {
    next = state.apply(tr);
  });
  expect(handled).toBe(true);
  return next;
}

function lines(state: EditorState) {
  const out: { type: string; id: string; text: string }[] = [];
  state.doc.forEach((n) => out.push({ type: n.type.name, id: n.attrs.id as string, text: n.textContent }));
  return out;
}

describe("Enter", () => {
  it("after a character cue starts dialogue with a new id", () => {
    const s = run(stateOf([["character", "c1", "ARJUN"]], 0, 5), enterElement);
    const l = lines(s);
    expect(l.map((x) => x.type)).toEqual(["character", "dialogue"]);
    expect(l[0]?.id).toBe("c1");
    expect(l[1]?.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(s.selection.$from.parent.type.name).toBe("dialogue");
  });

  it("after dialogue starts action", () => {
    const s = run(stateOf([["dialogue", "d1", "Hello."]], 0, 6), enterElement);
    expect(lines(s).map((x) => x.type)).toEqual(["dialogue", "action"]);
  });

  it("on an empty dialogue line turns it into action, keeping the id", () => {
    const s = run(stateOf([["dialogue", "d1", ""]], 0, 0), enterElement);
    expect(lines(s)).toEqual([{ type: "action", id: "d1", text: "" }]);
  });

  it("in the middle of a line splits it, and the first half keeps the id", () => {
    const s = run(stateOf([["action", "a1", "Rain falls."]], 0, 5), enterElement);
    const l = lines(s);
    expect(l.map((x) => [x.type, x.text])).toEqual([["action", "Rain "], ["action", "falls."]]);
    expect(l[0]?.id).toBe("a1");
    expect(l[1]?.id).not.toBe("a1");
  });

  it("at the start of a line pushes it down, and the text keeps its id", () => {
    const s = run(stateOf([["action", "a1", "Rain."]], 0, 0), enterElement);
    const l = lines(s);
    expect(l[1]).toEqual({ type: "action", id: "a1", text: "Rain." });
    expect(l[0]?.text).toBe("");
  });
});

describe("Tab", () => {
  it("turns action into a character cue, keeping id and text", () => {
    const s = run(stateOf([["action", "a1", "ARJUN"]], 0, 5), setElementType((t) => NEXT_ON_TAB[t]));
    expect(lines(s)).toEqual([{ type: "character", id: "a1", text: "ARJUN" }]);
  });

  it("drops the scene number when a scene heading changes type", () => {
    const doc = schema.nodeFromJSON({
      type: "doc",
      content: [{ type: "sceneHeading", attrs: { id: "s1", sceneNumber: "4A" }, content: [{ type: "text", text: "INT. ROOM" }] }],
    });
    const state = EditorState.create({ doc, selection: TextSelection.create(doc, 3) });
    const s = run(state, setElementType((t) => NEXT_ON_TAB[t]));
    expect(s.doc.firstChild?.type.name).toBe("action");
    expect(s.doc.firstChild?.attrs).toEqual({ id: "s1" });
  });
});

describe("toolbar add", () => {
  it("turns an empty line into the chosen element", () => {
    const s = run(stateOf([["action", "a1", ""]], 0, 0), addOrSetElement("sceneHeading"));
    expect(lines(s)).toEqual([{ type: "sceneHeading", id: "a1", text: "" }]);
  });

  it("adds the chosen element below a line with text and moves there", () => {
    const s = run(stateOf([["action", "a1", "Rain."], ["action", "a2", "Wind."]], 0, 2), addOrSetElement("character"));
    expect(lines(s).map((x) => x.type)).toEqual(["action", "character", "action"]);
    expect(s.selection.$from.parent.type.name).toBe("character");
  });
});

describe("Shift+Enter", () => {
  it("at the end of dialogue carries on the speech in a new dialogue line", () => {
    const next = run(stateOf([["character", "c", "MEERA"], ["dialogue", "d", "Wait."]], 1, 5), continueSpeech);
    expect(lines(next).map((l) => l.type)).toEqual(["character", "dialogue", "dialogue"]);
    expect(lines(next)[1]).toMatchObject({ id: "d", text: "Wait." });
    expect(next.selection.$from.parent.type.name).toBe("dialogue");
  });

  it("in the middle of dialogue splits the speech there", () => {
    const next = run(stateOf([["dialogue", "d", "Wait. Listen."]], 0, 5), continueSpeech);
    expect(lines(next).map((l) => [l.type, l.text])).toEqual([["dialogue", "Wait."], ["dialogue", " Listen."]]);
    expect(lines(next)[0]?.id).toBe("d");
  });

  it("after a parenthetical goes on to dialogue", () => {
    const next = run(stateOf([["parenthetical", "p", "(beat)"]], 0, 6), continueSpeech);
    expect(lines(next).map((l) => l.type)).toEqual(["parenthetical", "dialogue"]);
  });

  it("in action does what Enter does", () => {
    const next = run(stateOf([["action", "a", "Rain."]], 0, 5), continueSpeech);
    expect(lines(next).map((l) => l.type)).toEqual(["action", "action"]);
  });
});
