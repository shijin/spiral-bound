import { Extension } from "@tiptap/core";
import { Plugin } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

// Marks the element the cursor is in with the class sp-current, so the
// stylesheet can show the writer where they are. Only one element is
// marked, so this costs next to nothing per keystroke.
export const CurrentLine = Extension.create({
  name: "currentLine",
  addProseMirrorPlugins() {
    return [
      new Plugin({
        props: {
          decorations(state) {
            const { $from } = state.selection;
            if ($from.depth < 1) return DecorationSet.empty;
            const start = $from.before(1);
            const node = state.doc.nodeAt(start);
            if (!node) return DecorationSet.empty;
            return DecorationSet.create(state.doc, [Decoration.node(start, start + node.nodeSize, { class: "sp-current" })]);
          },
        },
      }),
    ];
  },
});
