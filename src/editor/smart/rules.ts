import type { ElementType } from "../../core/model/screenplay";

// Smart input: guesses from what the writer types, the same guesses Final
// Draft makes. Each rule looks at the line's type and its whole text just
// after a key is typed, and returns the type it should become, or null.

const SCENE_START = /^(int|ext|est|i\/e|int\.?\/ext)\.$/i;
const TRANSITION = /^[A-Z][A-Z .'-]* TO:$/;

export function smartTypeFor(type: ElementType, text: string): ElementType | null {
  // "INT." or "EXT." typed at the start of an action line.
  if (type === "action" && SCENE_START.test(text)) return "sceneHeading";
  // "(" typed on an empty dialogue line.
  if (type === "dialogue" && text === "(") return "parenthetical";
  // A line in capitals ending in "TO:", such as "CUT TO:".
  if (type === "action" && TRANSITION.test(text)) return "transition";
  return null;
}
