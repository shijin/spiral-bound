import { Extension } from "@tiptap/core";
import { enterElement, setElementType } from "./commands";
import { NEXT_ON_SHIFT_TAB, NEXT_ON_TAB } from "./flow";

// Keyboard behaviour for writing a script. High priority so these run
// before Tiptap's default Enter, which would create the wrong element.
export const ScreenplayKeys = Extension.create({
  name: "screenplayKeys",
  priority: 1000,

  addKeyboardShortcuts() {
    return {
      Enter: ({ editor }) => enterElement(editor.state, editor.view.dispatch),
      Tab: ({ editor }) =>
        setElementType((t) => NEXT_ON_TAB[t])(editor.state, editor.view.dispatch),
      "Shift-Tab": ({ editor }) =>
        setElementType((t) => NEXT_ON_SHIFT_TAB[t])(editor.state, editor.view.dispatch),
    };
  },
});
