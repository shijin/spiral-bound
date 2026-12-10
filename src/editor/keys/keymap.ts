import type { ElementType } from "../../core/model/screenplay";

// Every keyboard shortcut in the editor is listed here, once. The editor
// reads its bindings from this file and the help sheet shows the same
// list, so the two can never disagree.

/**
 * Alt+number picks an element, numbered in the same order as Final Draft.
 * Alt rather than Ctrl, because Ctrl+number switches browser tabs.
 */
export const ELEMENT_SHORTCUTS: Record<ElementType, string> = {
  sceneHeading: "Alt-1",
  action: "Alt-2",
  character: "Alt-3",
  parenthetical: "Alt-4",
  dialogue: "Alt-5",
  transition: "Alt-6",
  shot: "Alt-7",
};

export type KeyHelp = { keys: string; does: string };

export const KEY_HELP: readonly KeyHelp[] = [
  { keys: "Enter", does: "Start the next element (character to dialogue, dialogue to action)" },
  { keys: "Shift+Enter", does: "In dialogue, carry on the same speech on a new line" },
  { keys: "Enter on an empty line", does: "Turn it into action" },
  { keys: "Tab", does: "Action to character, dialogue to parenthetical" },
  { keys: "Shift+Tab", does: "Go back (dialogue to character, action to scene heading)" },
  { keys: "Alt+1", does: "Scene heading" },
  { keys: "Alt+2", does: "Action" },
  { keys: "Alt+3", does: "Character" },
  { keys: "Alt+4", does: "Parenthetical" },
  { keys: "Alt+5", does: "Dialogue" },
  { keys: "Alt+6", does: "Transition" },
  { keys: "Alt+7", does: "Shot" },
  { keys: "Ctrl+B / Ctrl+I / Ctrl+U", does: "Bold, italic, underline" },
  { keys: "Ctrl+Z / Ctrl+Y", does: "Undo, redo" },
];

/** "Alt-3" becomes "Alt+3" for showing to people. */
export function showKeys(binding: string): string {
  return binding.replace(/-/g, "+");
}
