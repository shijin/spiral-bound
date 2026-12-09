import { Extension } from "@tiptap/core";
import type { Node as PMNode } from "@tiptap/pm/model";
import { Plugin, PluginKey, TextSelection } from "@tiptap/pm/state";
import { Decoration, DecorationSet, type EditorView } from "@tiptap/pm/view";

/** Open review comments to mark on the page: how many, by element id, and what a click on a mark does. */
export type CommentMarkInput = {
  readonly counts: ReadonlyMap<string, number>;
  readonly onOpen: ((elementId: string) => void) | null;
};

export const commentMarksKey = new PluginKey<MarkState>("commentMarks");

type MarkState = CommentMarkInput & { readonly set: DecorationSet };

const NONE: CommentMarkInput = { counts: new Map(), onOpen: null };

function markButton(id: string, count: number): HTMLElement {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "sp-comment-mark";
  button.contentEditable = "false";
  // Out of the Tab order: inside the page Tab moves between screenplay
  // elements. The Comments button in the top bar reaches the same list.
  button.tabIndex = -1;
  button.dataset.line = id;
  button.textContent = String(count);
  const label = `${count} review ${count === 1 ? "comment" : "comments"} on this line`;
  button.setAttribute("aria-label", label);
  button.title = label;
  return button;
}

function build(doc: PMNode, counts: ReadonlyMap<string, number>): DecorationSet {
  if (counts.size === 0) return DecorationSet.empty;
  const decorations: Decoration[] = [];
  doc.forEach((node, pos) => {
    const id = String(node.attrs.id ?? "");
    const count = counts.get(id);
    if (!count) return;
    decorations.push(Decoration.node(pos, pos + node.nodeSize, { class: "sp-commented" }));
    decorations.push(
      Decoration.widget(pos + 1, () => markButton(id, count), { side: -1, ignoreSelection: true, key: `comment-${id}-${count}` }),
    );
  });
  return DecorationSet.create(doc, decorations);
}

/** Puts the cursor at the start of the line, so the comments panel shows that line's scene. */
function moveTo(view: EditorView, id: string) {
  let target: number | null = null;
  view.state.doc.forEach((node, pos) => {
    if (target === null && String(node.attrs.id ?? "") === id) target = pos + 1;
  });
  if (target !== null) view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, target)));
}

// Lines that reviewers commented on get a soft highlight, with a small count
// in the left margin. Pressing the count opens those comments. Only on
// screen: the PDF and the script itself never carry them.
export const CommentMarks = Extension.create({
  name: "commentMarks",
  addProseMirrorPlugins() {
    return [
      new Plugin<MarkState>({
        key: commentMarksKey,
        state: {
          init: () => ({ ...NONE, set: DecorationSet.empty }),
          apply(tr, old, _oldState, newState) {
            const input = tr.getMeta(commentMarksKey) as CommentMarkInput | undefined;
            if (input) return { ...input, set: build(newState.doc, input.counts) };
            // Built again from the ids, so a split line's new half is not marked.
            if (tr.docChanged && old.counts.size > 0) return { ...old, set: build(newState.doc, old.counts) };
            return old;
          },
        },
        props: {
          decorations: (state) => commentMarksKey.getState(state)?.set,
          handleDOMEvents: {
            mousedown(view, event) {
              const mark = event.target instanceof Element ? event.target.closest<HTMLElement>(".sp-comment-mark") : null;
              if (!mark?.dataset.line) return false;
              // Stops the editor treating the press as a click in the text.
              event.preventDefault();
              moveTo(view, mark.dataset.line);
              commentMarksKey.getState(view.state)?.onOpen?.(mark.dataset.line);
              return true;
            },
          },
        },
      }),
    ];
  },
});
