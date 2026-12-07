import type { PageLine } from "../../core/layout/paginate";
import type { PageLayout } from "../../core/layout/pageSpec";
import type { Mark, ScreenplayElement } from "../../core/model/screenplay";

// The layout engine works with plain text, since bold or italic never
// changes where a line breaks in Courier. This puts the writer's bold,
// italic and underline back onto the printed lines, by walking through each
// element's letters in step with its lines.

export type Segment = { readonly text: string; readonly marks: readonly Mark[] };

type StyledChar = { ch: string; marks: readonly Mark[] };

const NO_MARKS: readonly Mark[] = [];
const isSpace = (ch: string) => /\s/.test(ch);

function sameMarks(a: readonly Mark[], b: readonly Mark[]): boolean {
  return a.length === b.length && a.every((m) => b.includes(m));
}

function charsOf(element: ScreenplayElement, layout: PageLayout): StyledChar[] {
  const upper = layout.elements[element.type].uppercase;
  const out: StyledChar[] = [];
  for (const run of element.content) {
    const text = upper ? run.text.toLocaleUpperCase() : run.text;
    for (const ch of text) out.push({ ch, marks: run.marks ?? NO_MARKS });
  }
  return out;
}

function merge(chars: StyledChar[]): Segment[] {
  const segments: { text: string; marks: readonly Mark[] }[] = [];
  for (const c of chars) {
    const last = segments[segments.length - 1];
    if (last && sameMarks(last.marks, c.marks)) last.text += c.ch;
    else segments.push({ text: c.ch, marks: c.marks });
  }
  return segments;
}

/**
 * Returns a function that splits each printed line into styled pieces. Lines
 * must be passed in page order. Anything it cannot match, such as the
 * repeated name with (CONT'D), is returned plain.
 */
export function makeLineStyler(elements: readonly ScreenplayElement[], layout: PageLayout) {
  const byId = new Map(elements.map((e) => [e.id, e]));
  const chars = new Map<string, StyledChar[]>();
  const cursors = new Map<string, number>();
  const plain = (line: PageLine): Segment[] => [{ text: line.text, marks: NO_MARKS }];

  return (line: PageLine): Segment[] => {
    const element = line.elementId ? byId.get(line.elementId) : undefined;
    if (!element || !element.content.some((r) => r.marks?.length)) return plain(line);
    let source = chars.get(element.id);
    if (!source) {
      source = charsOf(element, layout);
      chars.set(element.id, source);
    }

    let at = cursors.get(element.id) ?? 0;
    const styled: StyledChar[] = [];
    for (const ch of line.text) {
      if (isSpace(ch)) {
        styled.push({ ch, marks: NO_MARKS });
        continue;
      }
      while (at < source.length && isSpace(source[at]!.ch)) at++;
      const match = source[at];
      if (!match || match.ch !== ch) return plain(line);
      styled.push(match);
      at++;
    }
    cursors.set(element.id, at);

    // A space takes the marks shared by the letters either side, so an
    // underline runs across the gap between two underlined words.
    for (let i = 0; i < styled.length; i++) {
      if (!isSpace(styled[i]!.ch)) continue;
      const before = styled.slice(0, i).reverse().find((c) => !isSpace(c.ch));
      const after = styled.slice(i + 1).find((c) => !isSpace(c.ch));
      if (before && after) styled[i] = { ch: styled[i]!.ch, marks: before.marks.filter((m) => after.marks.includes(m)) };
    }
    return merge(styled);
  };
}
