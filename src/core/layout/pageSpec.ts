import type { PAGE_SPECS } from "../model/project";
import type { ElementType } from "../model/screenplay";

// The single source of page measurements. The on-screen pages and the PDF
// both read from here, so they cannot drift apart.
//
// Screenplays are set in 12 point Courier: 10 characters per inch across
// and 6 lines per inch down. So widths below are in characters and heights
// in lines, and inches are only used to place things on paper.

export type PageSpecId = (typeof PAGE_SPECS)[number];

export type ElementLayout = {
  /** Characters from the left margin (1.5 inches from the paper's edge). */
  indent: number;
  /** Maximum characters on one line. */
  width: number;
  /** Blank lines before the element. Dropped at the top of a page. */
  spaceBefore: number;
  uppercase: boolean;
  align: "left" | "right";
};

export type PageLayout = {
  id: PageSpecId;
  label: string;
  paper: { widthIn: number; heightIn: number };
  margins: { topIn: number; bottomIn: number; leftIn: number; rightIn: number };
  /** Lines of script that fit between top and bottom margins. */
  linesPerPage: number;
  elements: Record<ElementType, ElementLayout>;
};

export const CHARS_PER_INCH = 10;
export const LINES_PER_INCH = 6;
export const FONT_SIZE_PT = 12;

// Element positions follow the common US standard (action at 1.5 inches,
// dialogue at 2.5, parenthetical at 3.1, character at 3.7). On A4 the same
// positions are kept and the extra paper goes to the right margin and to
// more lines per page, which is how the main screenwriting apps handle it.
const ELEMENTS: Record<ElementType, ElementLayout> = {
  sceneHeading: { indent: 0, width: 60, spaceBefore: 2, uppercase: true, align: "left" },
  action: { indent: 0, width: 60, spaceBefore: 1, uppercase: false, align: "left" },
  character: { indent: 22, width: 38, spaceBefore: 1, uppercase: true, align: "left" },
  parenthetical: { indent: 16, width: 23, spaceBefore: 0, uppercase: false, align: "left" },
  dialogue: { indent: 10, width: 35, spaceBefore: 0, uppercase: false, align: "left" },
  transition: { indent: 0, width: 60, spaceBefore: 1, uppercase: true, align: "right" },
  shot: { indent: 0, width: 60, spaceBefore: 1, uppercase: true, align: "left" },
};

const MARGINS = { topIn: 1, bottomIn: 1, leftIn: 1.5, rightIn: 1 };

function linesBetweenMargins(heightIn: number): number {
  return Math.floor((heightIn - MARGINS.topIn - MARGINS.bottomIn) * LINES_PER_INCH);
}

export const PAGE_LAYOUTS: Record<PageSpecId, PageLayout> = {
  "us-letter": {
    id: "us-letter",
    label: "US Letter",
    paper: { widthIn: 8.5, heightIn: 11 },
    margins: MARGINS,
    linesPerPage: linesBetweenMargins(11),
    elements: ELEMENTS,
  },
  a4: {
    id: "a4",
    label: "A4",
    paper: { widthIn: 210 / 25.4, heightIn: 297 / 25.4 },
    margins: { ...MARGINS, rightIn: 210 / 25.4 - MARGINS.leftIn - 6 },
    linesPerPage: linesBetweenMargins(297 / 25.4),
    elements: ELEMENTS,
  },
};
