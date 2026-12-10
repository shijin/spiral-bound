import { Extension } from "@tiptap/core";
import type { Node as PMNode, Slice } from "@tiptap/pm/model";
import { Plugin, PluginKey, TextSelection, type EditorState, type Transaction } from "@tiptap/pm/state";
import { newId } from "../../core/model/ids";
import { ELEMENT_TYPES, type ElementType } from "../../core/model/screenplay";

// Text pasted from outside the app (another file, Word, a PDF, a web page)
// has no screenplay types. Instead of landing as new action lines, it goes
// into the line the writer is on, so a heading stays a heading (with its
// scene number) and a speech stays dialogue. Elements copied inside the app
// keep their own types and are pasted as they are.

export type PastePlan = {
  /** Text that goes into the current line at the cursor. */
  here: string;
  /** New lines added after the current one. */
  after: { type: ElementType; text: string }[];
};

/** Tidies one pasted line: tabs and runs of spaces become one space. */
function tidy(line: string): string {
  return line.replace(/[\t\u00a0 ]+/g, " ").trim();
}

/** Splits pasted text into its non-empty lines. */
export function pastedLines(text: string): string[] {
  return text.split(/\r\n?|\n/).map(tidy).filter((l) => l.length > 0);
}

/**
 * Where pasted lines go, given the type of the line being written:
 * - dialogue or parenthetical: everything joins into this one speech;
 * - character: the first line is the name, the rest becomes one speech;
 * - anything else: the first line goes here, each other line becomes action.
 */
export function planPaste(current: ElementType, lines: readonly string[]): PastePlan | null {
  if (lines.length === 0) return null;
  const [first, ...rest] = lines as [string, ...string[]];
  if (current === "dialogue" || current === "parenthetical") {
    return { here: lines.join(" "), after: [] };
  }
  if (current === "character") {
    return { here: first, after: rest.length ? [{ type: "dialogue", text: rest.join(" ") }] : [] };
  }
  return { here: first, after: rest.map((text) => ({ type: "action" as const, text })) };
}

function isElementType(name: string): name is ElementType {
  return (ELEMENT_TYPES as readonly string[]).includes(name);
}

/** True when the clipboard holds elements copied from this app. */
function fromThisApp(html: string): boolean {
  return /class="[^"]*\bsp-el\b/.test(html);
}

/** The transaction for a paste from outside, or null to leave it to the editor. */
export function smartPaste(state: EditorState, slice: Slice, html: string): Transaction | null {
  if (html && fromThisApp(html)) return null;
  const { $from } = state.selection;
  if ($from.depth !== 1 || !isElementType($from.parent.type.name)) return null;
  // The same line can only be pasted into when the selection stays inside it.
  if (!state.selection.$to.sameParent($from)) return null;

  const plan = planPaste($from.parent.type.name, pastedLines(slice.content.textBetween(0, slice.content.size, "\n", "\n")));
  if (!plan) return null;

  const tr = state.tr.insertText(plan.here, state.selection.from, state.selection.to);
  if (plan.after.length === 0) return tr.scrollIntoView();

  // Text after the cursor moves to the end of the last new line, as a normal paste does.
  const cursor = tr.selection.from;
  const $cursor = tr.doc.resolve(cursor);
  const lineEnd = $cursor.end();
  const tail = tr.doc.textBetween(cursor, lineEnd);
  if (tail) tr.delete(cursor, lineEnd);

  const nodes: PMNode[] = plan.after.map((line, i) => {
    const text = i === plan.after.length - 1 ? line.text + tail : line.text;
    const type = state.schema.nodes[line.type]!;
    return type.create({ id: newId() }, text ? state.schema.text(text) : null);
  });
  const insertAt = tr.doc.resolve(cursor).after(1);
  tr.insert(insertAt, nodes);
  // Cursor at the end of the pasted text, before any moved tail.
  let end = insertAt;
  nodes.forEach((n) => (end += n.nodeSize));
  const caret = end - 1 - tail.length;
  tr.setSelection(TextSelection.create(tr.doc, caret));
  return tr.scrollIntoView();
}

export const smartPasteKey = new PluginKey("smartPaste");

export const SmartPaste = Extension.create({
  name: "smartPaste",
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: smartPasteKey,
        props: {
          handlePaste(view, event, slice) {
            const html = event.clipboardData?.getData("text/html") ?? "";
            const tr = smartPaste(view.state, slice, html);
            if (!tr) return false;
            view.dispatch(tr);
            return true;
          },
        },
      }),
    ];
  },
});
