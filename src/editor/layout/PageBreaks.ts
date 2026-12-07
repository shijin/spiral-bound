import { Extension } from "@tiptap/core";
import type { Node as PMNode } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { offsetOfLine, type BreakMarker } from "./breakMarkers";

// Draws page breaks into the editor: the end of one page, a gap, and the
// top of the next with its page number, plus (MORE) and the repeated
// character name when a speech runs over. These are decorations, so they
// are never part of the script text and never saved.
//
// Breaks arrive from the layout worker a moment after typing pauses. In
// between, the existing breaks move along with the text.

export const pageBreaksKey = new PluginKey<DecorationSet>("pageBreaks");

/** Where in the document each element starts, by id. */
function positionsById(doc: PMNode): Map<string, number> {
  const map = new Map<string, number>();
  doc.forEach((node, pos) => {
    const id = node.attrs.id as unknown;
    if (typeof id === "string") map.set(id, pos);
  });
  return map;
}

function breakDom(m: BreakMarker, inline: boolean): HTMLElement {
  const tag = inline ? "span" : "div";
  const root = document.createElement(tag);
  root.className = inline ? "sp-break sp-break-inline" : "sp-break sp-break-block";
  root.contentEditable = "false";
  root.setAttribute("aria-hidden", "true");
  root.dataset.page = String(m.pageNumber);

  const part = (cls: string, text = "") => {
    const el = document.createElement(tag);
    el.className = cls;
    el.textContent = text;
    root.appendChild(el);
    return el;
  };

  if (m.more) part("sp-break-more", "(MORE)");
  const filler = part("sp-break-filler");
  filler.style.height = `${m.blankLinesBefore * 12}pt`;
  part("sp-break-bottom");
  part("sp-break-gap");
  part("sp-break-top", `${m.pageNumber}.`);
  if (m.continuedCue) part("sp-break-cue", m.continuedCue);
  return root;
}

export function buildDecorations(doc: PMNode, markers: readonly BreakMarker[]): DecorationSet {
  const at = positionsById(doc);
  const decos: Decoration[] = [];
  for (const m of markers) {
    const pos = at.get(m.elementId);
    if (pos === undefined) continue; // deleted since the layout ran
    const node = doc.nodeAt(pos);
    if (!node) continue;
    const key = `${m.pageNumber}:${m.elementId}:${m.lineIndex}:${m.blankLinesBefore}:${m.continuedCue ?? ""}`;
    if (m.lineIndex === 0) {
      decos.push(Decoration.widget(pos, () => breakDom(m, false), { side: -1, key, ignoreSelection: true }));
    } else {
      const offset = offsetOfLine(node.textContent, m.linesBefore, m.lineIndex);
      const inside = Math.min(pos + 1 + offset, pos + node.nodeSize - 1);
      decos.push(Decoration.widget(inside, () => breakDom(m, true), { side: -1, key, ignoreSelection: true }));
    }
  }
  return DecorationSet.create(doc, decos);
}

export const PageBreaks = Extension.create({
  name: "pageBreaks",
  addProseMirrorPlugins() {
    return [
      new Plugin<DecorationSet>({
        key: pageBreaksKey,
        state: {
          init: () => DecorationSet.empty,
          apply(tr, old, _oldState, newState) {
            const markers = tr.getMeta(pageBreaksKey) as BreakMarker[] | undefined;
            if (markers) return buildDecorations(newState.doc, markers);
            return tr.docChanged ? old.map(tr.mapping, tr.doc) : old;
          },
        },
        props: {
          decorations: (state) => pageBreaksKey.getState(state),
        },
      }),
    ];
  },
});
