import { Extension } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import { Plugin, PluginKey, type EditorState, type Transaction } from "@tiptap/pm/state";
import { ELEMENT_TYPES, type ElementType } from "../../core/model/screenplay";
import { smartTypeFor } from "./rules";

export const smartInputKey = new PluginKey("smartInput");

function isElementType(name: string): name is ElementType {
  return (ELEMENT_TYPES as readonly string[]).includes(name);
}

/**
 * Handles one typed piece of text. The text goes in as normal first, then
 * the type change is applied as a separate undo step, so a single Ctrl+Z
 * undoes a wrong guess and keeps what was typed.
 */
export function smartInput(
  state: EditorState,
  from: number,
  to: number,
  text: string,
  dispatch: (tr: Transaction) => void,
  currentState: () => EditorState,
): boolean {
  const $from = state.doc.resolve(from);
  const node = $from.parent;
  if (!isElementType(node.type.name) || $from.depth !== 1) return false;
  // Only when typing at the end of the line.
  if (state.doc.resolve(to).parentOffset !== node.content.size) return false;

  const after = node.textBetween(0, $from.parentOffset) + text;
  const target = smartTypeFor(node.type.name, after);
  const targetType = target ? state.schema.nodes[target] : undefined;
  if (!targetType) return false;

  dispatch(state.tr.insertText(text, from, to));
  const next = currentState();
  const pos = next.selection.$from.before();
  dispatch(closeHistory(next.tr).setNodeMarkup(pos, targetType, { id: node.attrs.id }));
  return true;
}

export const SmartInput = Extension.create({
  name: "smartInput",
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: smartInputKey,
        props: {
          handleTextInput(view, from, to, text) {
            return smartInput(
              view.state, from, to, text,
              (tr) => view.dispatch(tr),
              () => view.state,
            );
          },
        },
      }),
    ];
  },
});
