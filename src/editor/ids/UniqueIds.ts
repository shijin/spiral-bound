import { Extension } from "@tiptap/core";
import type { Node as PMNode } from "@tiptap/pm/model";
import { Plugin, PluginKey, type Transaction } from "@tiptap/pm/state";
import { Mapping } from "@tiptap/pm/transform";
import { newId } from "../../core/model/ids";

// Every element must have its own id, because notes, scene analyses and
// mentor comments point at it. Commands already give new elements new ids,
// but paste, drag and drop and other edits can copy an element with its id.
// This plugin checks after every change and repairs anything missing or
// duplicated.
//
// When two elements share an id, the one that already had it before the
// change keeps it, so a pasted copy never steals the original's notes.

export const uniqueIdsKey = new PluginKey("uniqueIds");

/** Positions of top-level elements whose id must be replaced. */
export function findIdFixes(doc: PMNode, keeperPosById: Map<string, number>): number[] {
  const firstPosById = new Map<string, number>();
  const counts = new Map<string, number>();
  doc.forEach((node, pos) => {
    const id = node.attrs.id as unknown;
    if (typeof id !== "string" || id === "") return;
    counts.set(id, (counts.get(id) ?? 0) + 1);
    if (!firstPosById.has(id)) firstPosById.set(id, pos);
  });

  const fixes: number[] = [];
  doc.forEach((node, pos) => {
    const id = node.attrs.id as unknown;
    if (typeof id !== "string" || id === "") {
      fixes.push(pos);
      return;
    }
    if ((counts.get(id) ?? 0) < 2) return;
    const keeper = keeperPosById.get(id);
    const keeperIsValid =
      keeper !== undefined && doc.nodeAt(keeper)?.attrs.id === id;
    const keepPos = keeperIsValid ? keeper : firstPosById.get(id);
    if (pos !== keepPos) fixes.push(pos);
  });
  return fixes;
}

function idPositions(doc: PMNode): Map<string, number> {
  const out = new Map<string, number>();
  doc.forEach((node, pos) => {
    const id = node.attrs.id as unknown;
    if (typeof id === "string" && id !== "" && !out.has(id)) out.set(id, pos);
  });
  return out;
}

export function uniqueIdsPlugin(): Plugin {
  return new Plugin({
    key: uniqueIdsKey,
    appendTransaction(transactions: readonly Transaction[], oldState, newState) {
      if (!transactions.some((tr) => tr.docChanged)) return null;

      // Where each id lived before the change, moved to where it is now.
      const mapping = new Mapping();
      for (const tr of transactions) mapping.appendMapping(tr.mapping);
      const keepers = new Map<string, number>();
      for (const [id, pos] of idPositions(oldState.doc)) {
        const result = mapping.mapResult(pos, 1);
        if (!result.deleted) keepers.set(id, result.pos);
      }

      const fixes = findIdFixes(newState.doc, keepers);
      if (fixes.length === 0) return null;
      const tr = newState.tr;
      for (const pos of fixes) {
        const node = tr.doc.nodeAt(pos);
        if (node) tr.setNodeMarkup(pos, undefined, { ...node.attrs, id: newId() });
      }
      return tr;
    },
  });
}

export const UniqueIds = Extension.create({
  name: "uniqueIds",
  addProseMirrorPlugins() {
    return [uniqueIdsPlugin()];
  },
});
