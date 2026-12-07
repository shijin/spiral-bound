import { Extension } from "@tiptap/core";
import type { Node as PMNode } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

/** Scene numbers by heading id. An empty map shows none. */
export const sceneNumbersKey = new PluginKey<DecorationSet>("sceneNumbers");

function build(doc: PMNode, numbers: ReadonlyMap<string, string>): DecorationSet {
  if (numbers.size === 0) return DecorationSet.empty;
  const decorations: Decoration[] = [];
  doc.forEach((node, pos) => {
    const number = numbers.get(String(node.attrs.id ?? ""));
    if (node.type.name === "sceneHeading" && number) {
      decorations.push(Decoration.node(pos, pos + node.nodeSize, { "data-number": number }));
    }
  });
  return DecorationSet.create(doc, decorations);
}

// Shows each scene's number in the page margins, the way the PDF prints it.
// The numbers arrive with each page layout, a moment after typing pauses.
export const SceneNumbers = Extension.create({
  name: "sceneNumbers",
  addProseMirrorPlugins() {
    return [
      new Plugin<DecorationSet>({
        key: sceneNumbersKey,
        state: {
          init: () => DecorationSet.empty,
          apply(tr, old, _oldState, newState) {
            const numbers = tr.getMeta(sceneNumbersKey) as ReadonlyMap<string, string> | undefined;
            if (numbers) return build(newState.doc, numbers);
            return tr.docChanged ? old.map(tr.mapping, tr.doc) : old;
          },
        },
        props: {
          decorations: (state) => sceneNumbersKey.getState(state),
        },
      }),
    ];
  },
});
