import type { Command } from "@tiptap/pm/state";
import { TextSelection } from "@tiptap/pm/state";
import { newId } from "../../core/model/ids";
import { ELEMENT_TYPES, type ElementType } from "../../core/model/screenplay";
import { NEXT_ON_ENTER } from "./flow";

// Plain ProseMirror commands, so they can be tested without a browser.
// Every new element gets a fresh id here, and changing an element's type
// keeps its id, because notes and analyses are attached to that id.

function isElementType(name: string): name is ElementType {
  return (ELEMENT_TYPES as readonly string[]).includes(name);
}

/** Change the current element to another type, keeping its id and text. */
export function setElementType(pick: (current: ElementType) => ElementType): Command {
  return (state, dispatch) => {
    const { $from } = state.selection;
    const node = $from.parent;
    if (!isElementType(node.type.name)) return false;
    const target = pick(node.type.name);
    if (target === node.type.name) return true;
    const type = state.schema.nodes[target];
    if (!type) return false;
    if (dispatch) {
      const pos = $from.before();
      // Only the id carries over. A scene number means nothing on other types.
      dispatch(state.tr.setNodeMarkup(pos, type, { id: node.attrs.id }).scrollIntoView());
    }
    return true;
  };
}

/** Enter: start the next element, or split the current one. */
export const enterElement: Command = (state, dispatch) => {
  const tr = state.tr;
  if (!state.selection.empty) tr.deleteSelection();
  const $from = tr.selection.$from;
  const node = $from.parent;
  if (!isElementType(node.type.name)) return false;
  const typeName = node.type.name;

  // Enter on an empty line that is not action turns it into action,
  // the usual way to step out of dialogue.
  if (node.content.size === 0 && typeName !== "action") {
    const action = state.schema.nodes.action;
    if (!action) return false;
    tr.setNodeMarkup($from.before(), action, { id: node.attrs.id });
    dispatch?.(tr.scrollIntoView());
    return true;
  }

  const atEnd = $from.parentOffset === node.content.size;
  const atStart = $from.parentOffset === 0;

  if (atEnd) {
    const nextType = state.schema.nodes[NEXT_ON_ENTER[typeName]];
    if (!nextType) return false;
    const after = $from.after();
    tr.insert(after, nextType.create({ id: newId() }));
    tr.setSelection(TextSelection.create(tr.doc, after + 1));
  } else if (atStart) {
    // Push the line down by adding an empty element above it, so the text
    // keeps its id.
    tr.insert($from.before(), node.type.create({ id: newId() }));
  } else {
    // Mid-line: split into two elements of the same type. The second half
    // is new text, so it gets the new id.
    tr.split($from.pos, 1, [{ type: node.type, attrs: { id: newId() } }]);
  }
  dispatch?.(tr.scrollIntoView());
  return true;
};

/**
 * Toolbar action. On an empty line, turn that line into `target`. On a line
 * with text, add a new `target` element below it and move the cursor there,
 * so clicking "Character" after an action line starts a new cue.
 */
export function addOrSetElement(target: ElementType): Command {
  return (state, dispatch) => {
    const { $from } = state.selection;
    const node = $from.parent;
    if (!isElementType(node.type.name)) return false;
    if (node.content.size === 0) {
      return setElementType(() => target)(state, dispatch);
    }
    const type = state.schema.nodes[target];
    if (!type) return false;
    if (dispatch) {
      const after = $from.after();
      const tr = state.tr.insert(after, type.create({ id: newId() }));
      tr.setSelection(TextSelection.create(tr.doc, after + 1));
      dispatch(tr.scrollIntoView());
    }
    return true;
  };
}

/**
 * Shift+Enter: carry on speaking. In dialogue (or a parenthetical, or the
 * cue) the next line is more dialogue from the same character, instead of
 * the action that Enter starts. Dialogue lines in a row print as one speech
 * with no blank line between. Mid-line it splits the speech in two there.
 * Anywhere else it does what Enter does.
 */
export const continueSpeech: Command = (state, dispatch) => {
  const { $from, empty } = state.selection;
  const node = $from.parent;
  const typeName = node.type.name;
  if (!empty || !["dialogue", "parenthetical", "character"].includes(typeName)) return enterElement(state, dispatch);
  const dialogue = state.schema.nodes.dialogue;
  if (!dialogue) return false;
  const atEnd = $from.parentOffset === node.content.size;
  if (typeName === "dialogue" && !atEnd && $from.parentOffset > 0) {
    // The second half is new text, so it gets the new id.
    dispatch?.(state.tr.split($from.pos, 1, [{ type: dialogue, attrs: { id: newId() } }]).scrollIntoView());
    return true;
  }
  if (dispatch) {
    const after = $from.after();
    const tr = state.tr.insert(after, dialogue.create({ id: newId() }));
    tr.setSelection(TextSelection.create(tr.doc, after + 1));
    dispatch(tr.scrollIntoView());
  }
  return true;
};
