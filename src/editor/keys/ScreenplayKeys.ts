import { Extension, type Editor } from "@tiptap/core";
import { ELEMENT_TYPES } from "../../core/model/screenplay";
import { continueSpeech, enterElement, setElementType } from "./commands";
import { NEXT_ON_SHIFT_TAB, NEXT_ON_TAB } from "./flow";
import { ELEMENT_SHORTCUTS } from "./keymap";

// Keyboard behaviour for writing a script. High priority so these run
// before Tiptap's default Enter, which would create the wrong element.
// The key names come from keymap.ts, which also feeds the help sheet.
export const ScreenplayKeys = Extension.create({
  name: "screenplayKeys",
  priority: 1000,

  addKeyboardShortcuts() {
    const bindings: Record<string, (props: { editor: Editor }) => boolean> = {
      Enter: ({ editor }) => enterElement(editor.state, editor.view.dispatch),
      "Shift-Enter": ({ editor }) => continueSpeech(editor.state, editor.view.dispatch),
      Tab: ({ editor }) =>
        setElementType((t) => NEXT_ON_TAB[t])(editor.state, editor.view.dispatch),
      "Shift-Tab": ({ editor }) =>
        setElementType((t) => NEXT_ON_SHIFT_TAB[t])(editor.state, editor.view.dispatch),
    };
    for (const type of ELEMENT_TYPES) {
      bindings[ELEMENT_SHORTCUTS[type]] = ({ editor }) =>
        setElementType(() => type)(editor.state, editor.view.dispatch);
    }
    return bindings;
  },
});
