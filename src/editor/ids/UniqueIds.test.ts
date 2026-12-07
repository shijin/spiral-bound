import { describe, expect, it } from "vitest";
import { getSchema } from "@tiptap/core";
import { Slice, Fragment } from "@tiptap/pm/model";
import { EditorState, TextSelection, type Transaction } from "@tiptap/pm/state";
import { history, undo, redo } from "@tiptap/pm/history";
import { screenplaySchemaExtensions } from "../schema/nodes";
import { enterElement } from "../keys/commands";
import { uniqueIdsPlugin } from "./UniqueIds";

const schema = getSchema(screenplaySchemaExtensions);

function make(ids: (string | null)[]): EditorState {
  const doc = schema.nodeFromJSON({
    type: "doc",
    content: ids.map((id, i) => ({ type: "action", attrs: { id }, content: [{ type: "text", text: `line ${i}` }] })),
  });
  return EditorState.create({ doc, plugins: [uniqueIdsPlugin(), history()] });
}

function apply(state: EditorState, tr: Transaction): EditorState {
  return state.applyTransaction(tr).state;
}

function ids(state: EditorState): string[] {
  const out: string[] = [];
  state.doc.forEach((n) => out.push(n.attrs.id as string));
  return out;
}

function expectUnique(state: EditorState) {
  const list = ids(state);
  expect(list.every((id) => typeof id === "string" && id.length > 0)).toBe(true);
  expect(new Set(list).size).toBe(list.length);
}

describe("unique ids", () => {
  it("gives an id to an element inserted without one", () => {
    let s = make(["a", "b"]);
    s = apply(s, s.tr.insert(0, schema.nodes.action!.create({ id: null })));
    expectUnique(s);
    expect(ids(s).slice(1)).toEqual(["a", "b"]);
  });

  it("lets the original keep its id when a copy is pasted above it", () => {
    let s = make(["a", "b"]);
    const copy = s.doc.child(1); // element "b"
    s = apply(s, s.tr.replace(0, 0, new Slice(Fragment.from(copy), 0, 0)));
    expectUnique(s);
    // Original "b" is now third, and still has its id.
    expect(ids(s)[2]).toBe("b");
    expect(ids(s)[0]).not.toBe("b");
  });

  it("lets the original keep its id when a copy is pasted below it", () => {
    let s = make(["a", "b"]);
    const copy = s.doc.child(0);
    s = apply(s, s.tr.replace(s.doc.content.size, s.doc.content.size, new Slice(Fragment.from(copy), 0, 0)));
    expectUnique(s);
    expect(ids(s)[0]).toBe("a");
  });

  it("stays unique through splits, joins, undo and redo", () => {
    let s = make(["a", "b", "c"]);
    // Split line 1 in the middle, join two lines, then undo and redo all.
    s = apply(s, s.tr.setSelection(TextSelection.create(s.doc, 3)));
    enterElement(s, (tr) => (s = apply(s, tr)));
    expectUnique(s);
    s = apply(s, s.tr.join(s.doc.child(0).nodeSize));
    expectUnique(s);
    for (let i = 0; i < 3; i++) undo(s, (tr) => (s = apply(s, tr)));
    expectUnique(s);
    for (let i = 0; i < 3; i++) redo(s, (tr) => (s = apply(s, tr)));
    expectUnique(s);
  });

  it("survives a random editing session with no duplicates", () => {
    let s = make(["a", "b", "c", "d"]);
    let seed = 42;
    const rand = (n: number) => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed % n;
    };
    for (let step = 0; step < 300; step++) {
      const count = s.doc.childCount;
      const i = rand(count);
      let pos = 0;
      for (let k = 0; k < i; k++) pos += s.doc.child(k).nodeSize;
      const node = s.doc.child(i);
      switch (rand(4)) {
        case 0: // split somewhere inside
          s = apply(s, s.tr.setSelection(TextSelection.create(s.doc, pos + 1 + rand(node.content.size + 1))));
          enterElement(s, (tr) => (s = apply(s, tr)));
          break;
        case 1: // paste a copy of a random element at a random boundary
          s = apply(s, s.tr.replace(pos, pos, new Slice(Fragment.from(s.doc.child(rand(count))), 0, 0)));
          break;
        case 2: // join with the next element
          if (i + 1 < count) s = apply(s, s.tr.join(pos + node.nodeSize));
          break;
        case 3: // undo
          undo(s, (tr) => (s = apply(s, tr)));
          break;
      }
      expectUnique(s);
    }
  });
});
