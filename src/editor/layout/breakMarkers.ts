import type { Page } from "../../core/layout/paginate";

// Where each page break falls, in terms the editor can find: which element
// the new page starts in, and at which of its printed lines. Line 0 means
// the break comes before the element; a higher number means the element
// itself is split across the two pages.

export type BreakMarker = {
  /** The page that starts here. */
  pageNumber: number;
  elementId: string;
  lineIndex: number;
  /** The element's printed lines on earlier pages, to find the split point. */
  linesBefore: string[];
  /** Blank lines left at the bottom of the page before, to keep pages even. */
  blankLinesBefore: number;
  /** For a speech split across pages: the repeated cue, such as "MEERA (CONT'D)". */
  continuedCue: string | null;
  /** True when (MORE) is printed at the bottom of the page before. */
  more: boolean;
};

export function breakMarkers(pages: readonly Page[], linesPerPage: number): BreakMarker[] {
  const markers: BreakMarker[] = [];
  // How many printed lines of each element have been placed so far.
  const linesSoFar = new Map<string, string[]>();

  pages.forEach((page, i) => {
    if (i > 0) {
      const prev = pages[i - 1] as Page;
      const lastY = prev.lines.at(-1)?.y ?? -1;
      const more = prev.lines.at(-1)?.kind === "more";
      // A repeated cue at the top belongs to the speech, not to a new element.
      const first = page.lines[0];
      const repeatsCue = more && first?.kind === "character";
      const startLine = repeatsCue ? page.lines.find((l) => l.elementId !== first.elementId) : first;
      if (startLine?.elementId) {
        markers.push({
          pageNumber: page.number,
          elementId: startLine.elementId,
          lineIndex: linesSoFar.get(startLine.elementId)?.length ?? 0,
          linesBefore: [...(linesSoFar.get(startLine.elementId) ?? [])],
          blankLinesBefore: Math.max(0, linesPerPage - (lastY + 1)),
          continuedCue: repeatsCue ? (first?.text ?? null) : null,
          more,
        });
      }
    }
    for (const line of page.lines) {
      if (!line.elementId) continue;
      // The repeated cue is drawn by the marker, not counted as a line.
      if (line.kind === "character" && line.text.endsWith("(CONT'D)") && linesSoFar.has(line.elementId)) continue;
      const list = linesSoFar.get(line.elementId) ?? [];
      list.push(line.text);
      linesSoFar.set(line.elementId, list);
    }
  });
  return markers;
}

/**
 * Character offset in the element's text where printed line `lineIndex`
 * starts. Wrapping only ever drops spaces at line ends, so walking the
 * printed lines through the text finds it.
 */
export function offsetOfLine(text: string, lines: readonly string[], lineIndex: number): number {
  let pos = 0;
  const skipSpaces = () => {
    while (text[pos] === " ") pos++;
  };
  for (let i = 0; i < lineIndex && i < lines.length; i++) {
    skipSpaces();
    pos += (lines[i] ?? "").length;
  }
  skipSpaces();
  return Math.min(pos, text.length);
}
