import { Extension } from "@tiptap/core";
import { Plugin, PluginKey, type Command, type EditorState } from "@tiptap/pm/state";
import { ELEMENT_TYPES, type ElementType } from "../../core/model/screenplay";
import { collectNames, cueName, suggestionsFor, type Line } from "./suggest";

export type AutocompleteState = {
  items: string[];
  index: number;
  /** Document positions of the text a chosen item replaces. */
  from: number;
  to: number;
  /** The line text when Escape was pressed, so the menu stays closed. */
  dismissedFor: string | null;
} | null;

type Meta = { move: 1 | -1 } | { dismiss: true };

export const autocompleteKey = new PluginKey<AutocompleteState>("autocomplete");

function isElementType(name: string): name is ElementType {
  return (ELEMENT_TYPES as readonly string[]).includes(name);
}

function compute(state: EditorState, dismissedFor: string | null): AutocompleteState {
  const { selection, doc } = state;
  if (!selection.empty) return null;
  const $pos = selection.$from;
  const node = $pos.parent;
  if ($pos.depth !== 1 || !isElementType(node.type.name)) return null;
  if (node.type.name !== "character" && node.type.name !== "sceneHeading" && node.type.name !== "action") return null;
  if ($pos.parentOffset !== node.content.size) return null;
  if (dismissedFor === node.textContent) return { items: [], index: 0, from: 0, to: 0, dismissedFor };

  // Names come from every other line, so the half-typed one is not offered.
  const current = $pos.index(0);
  const lines: Line[] = [];
  doc.forEach((child, _offset, i) => {
    if (i !== current && isElementType(child.type.name)) {
      lines.push({ type: child.type.name, text: child.textContent });
    }
  });
  // The last cue before this line in the same scene, for (CONT'D).
  let lastSpeaker: string | null = null;
  for (let i = current - 1; i >= 0; i--) {
    const child = doc.child(i);
    if (child.type.name === "sceneHeading") break;
    if (child.type.name === "character") {
      lastSpeaker = cueName(child.textContent);
      break;
    }
  }
  const found = suggestionsFor({ type: node.type.name, text: node.textContent }, collectNames(lines), lastSpeaker);
  if (!found) return null;
  const start = $pos.start();
  return {
    items: found.items,
    index: 0,
    from: start + found.replaceFrom,
    to: start + found.replaceTo,
    dismissedFor: null,
  };
}

export function isOpen(s: AutocompleteState): s is NonNullable<AutocompleteState> {
  return s !== null && s.items.length > 0;
}

/** Puts the highlighted suggestion (or the one given) into the line. */
export function acceptSuggestion(choice?: number): Command {
  return (state, dispatch) => {
    const s = autocompleteKey.getState(state) ?? null;
    if (!isOpen(s)) return false;
    const item = s.items[choice ?? s.index];
    if (item === undefined) return false;
    const tr = state.tr.insertText(item, s.from, s.to);
    // A name picked on an action line makes it a character cue, so Enter then goes to dialogue.
    const { $from } = state.selection;
    const character = state.schema.nodes.character;
    if ($from.parent.type.name === "action" && character) {
      tr.setNodeMarkup($from.before(), character, { id: $from.parent.attrs.id });
    }
    dispatch?.(tr.scrollIntoView());
    return true;
  };
}

export function autocompletePlugin(): Plugin<AutocompleteState> {
  return new Plugin<AutocompleteState>({
    key: autocompleteKey,
    state: {
      init: (_config, state) => compute(state, null),
      apply(tr, old, _oldState, newState) {
        const meta = tr.getMeta(autocompleteKey) as Meta | undefined;
        if (meta && "dismiss" in meta) {
          const text = newState.selection.$from.parent.textContent;
          return { items: [], index: 0, from: 0, to: 0, dismissedFor: text };
        }
        if (meta && "move" in meta && isOpen(old)) {
          const n = old.items.length;
          return { ...old, index: (old.index + meta.move + n) % n };
        }
        if (!tr.docChanged && !tr.selectionSet) return old;
        return compute(newState, old?.dismissedFor ?? null);
      },
    },
    props: {
      handleKeyDown(view, event) {
        const s = autocompleteKey.getState(view.state) ?? null;
        if (!isOpen(s)) return false;
        const move = (dir: 1 | -1) => view.dispatch(view.state.tr.setMeta(autocompleteKey, { move: dir }));
        switch (event.key) {
          case "ArrowDown":
            move(1);
            return true;
          case "ArrowUp":
            move(-1);
            return true;
          case "Enter":
          case "Tab":
            return acceptSuggestion()(view.state, view.dispatch);
          case "Escape":
            view.dispatch(view.state.tr.setMeta(autocompleteKey, { dismiss: true }));
            return true;
          default:
            return false;
        }
      },
    },
  });
}

// Higher priority than ScreenplayKeys, so Enter and Tab pick a suggestion
// while the list is open instead of moving to the next element.
export const Autocomplete = Extension.create({
  name: "autocomplete",
  priority: 1100,
  addProseMirrorPlugins() {
    return [autocompletePlugin()];
  },
});
