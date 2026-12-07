import type { ElementType } from "../../core/model/screenplay";

// Which element comes next, following the habits of Final Draft so writers
// moving from it feel at home. Kept as plain tables so they are easy to read,
// test and change.

/** The element created when Enter is pressed at the end of a line. */
export const NEXT_ON_ENTER: Record<ElementType, ElementType> = {
  sceneHeading: "action",
  action: "action",
  character: "dialogue",
  parenthetical: "dialogue",
  dialogue: "action",
  transition: "sceneHeading",
  shot: "action",
};

/** What Tab turns the current element into. */
export const NEXT_ON_TAB: Record<ElementType, ElementType> = {
  sceneHeading: "action",
  action: "character",
  character: "action",
  parenthetical: "dialogue",
  dialogue: "parenthetical",
  transition: "action",
  shot: "action",
};

/** What Shift+Tab turns the current element into. */
export const NEXT_ON_SHIFT_TAB: Record<ElementType, ElementType> = {
  sceneHeading: "action",
  action: "sceneHeading",
  character: "action",
  parenthetical: "dialogue",
  dialogue: "character",
  transition: "action",
  shot: "action",
};
