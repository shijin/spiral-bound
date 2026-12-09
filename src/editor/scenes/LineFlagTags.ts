import { Extension } from "@tiptap/core";
import type { Node as PMNode } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

/** The tag to show beside each flagged line, by element id. An empty map shows none. */
export const lineFlagTagsKey = new PluginKey<TagState>("lineFlagTags");

type TagState = { readonly tags: ReadonlyMap<string, string>; readonly set: DecorationSet };

function build(doc: PMNode, tags: ReadonlyMap<string, string>): DecorationSet {
  if (tags.size === 0) return DecorationSet.empty;
  const decorations: Decoration[] = [];
  doc.forEach((node, pos) => {
    const tag = tags.get(String(node.attrs.id ?? ""));
    if (tag) decorations.push(Decoration.node(pos, pos + node.nodeSize, { "data-flags": tag, class: "sp-flagged" }));
  });
  return DecorationSet.create(doc, decorations);
}

// Shows the writer's line flags as a small tag in the right margin of the
// page. Only on screen: the PDF and the script itself never carry them.
export const LineFlagTags = Extension.create({
  name: "lineFlagTags",
  addProseMirrorPlugins() {
    return [
      new Plugin<TagState>({
        key: lineFlagTagsKey,
        state: {
          init: () => ({ tags: new Map(), set: DecorationSet.empty }),
          apply(tr, old, _oldState, newState) {
            const tags = tr.getMeta(lineFlagTagsKey) as ReadonlyMap<string, string> | undefined;
            if (tags) return { tags, set: build(newState.doc, tags) };
            // Built again from the ids, so a split line's new half never takes the tag.
            if (tr.docChanged && old.tags.size > 0) return { tags: old.tags, set: build(newState.doc, old.tags) };
            return old;
          },
        },
        props: {
          decorations: (state) => lineFlagTagsKey.getState(state)?.set,
        },
      }),
    ];
  },
});
