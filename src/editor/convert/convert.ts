import type { JSONContent } from "@tiptap/core";
import {
  ELEMENT_TYPES,
  type ElementType,
  type ScreenplayElement,
  type TextRun,
} from "../../core/model/screenplay";

type Mark = NonNullable<TextRun["marks"]>[number];

// The file format is the source of truth and Tiptap JSON is only how the
// editor holds it while typing. These two functions are the only bridge,
// so a round trip must give back exactly what went in.

export function toEditorDoc(elements: readonly ScreenplayElement[]): JSONContent {
  return {
    type: "doc",
    content: elements.map((el) => {
      const attrs: Record<string, unknown> = { id: el.id };
      if (el.type === "sceneHeading") attrs.sceneNumber = el.sceneNumber ?? null;
      const node: JSONContent = { type: el.type, attrs };
      // ProseMirror does not allow empty text nodes, so empty runs are skipped.
      const content = el.content
        .filter((run) => run.text.length > 0)
        .map((run): JSONContent => {
          const text: JSONContent = { type: "text", text: run.text };
          if (run.marks && run.marks.length > 0) {
            text.marks = run.marks.map((m) => ({ type: m }));
          }
          return text;
        });
      if (content.length > 0) node.content = content;
      return node;
    }),
  };
}

export type FromEditorProblem = { kind: "unknown-node"; nodeType: string };

export function fromEditorDoc(doc: JSONContent): {
  elements: ScreenplayElement[];
  problems: FromEditorProblem[];
} {
  const elements: ScreenplayElement[] = [];
  const problems: FromEditorProblem[] = [];

  for (const node of doc.content ?? []) {
    const type = node.type ?? "";
    if (!isElementType(type)) {
      // The schema should make this impossible; report rather than drop silently.
      problems.push({ kind: "unknown-node", nodeType: type });
      continue;
    }
    const id = node.attrs?.id;
    const base: ScreenplayElement = {
      id: typeof id === "string" ? id : "",
      type,
      content: mergeRuns((node.content ?? []).map(toRun)),
    };
    // Model objects are read-only, so a scene number is added by copying.
    const n = node.attrs?.sceneNumber;
    const hasNumber = type === "sceneHeading" && typeof n === "string" && n.length > 0;
    elements.push(hasNumber ? { ...base, sceneNumber: n } : base);
  }
  return { elements, problems };
}

function isElementType(type: string): type is ElementType {
  return (ELEMENT_TYPES as readonly string[]).includes(type);
}

function toRun(node: JSONContent): TextRun {
  const marks = (node.marks ?? [])
    .map((m) => m.type as Mark)
    .sort();
  return marks.length > 0
    ? { text: node.text ?? "", marks }
    : { text: node.text ?? "" };
}

// Same rule as the writer: neighbouring runs with the same marks become one,
// so the same script always gives the same bytes.
function mergeRuns(runs: TextRun[]): TextRun[] {
  const out: TextRun[] = [];
  for (const run of runs) {
    const last = out[out.length - 1];
    if (last && sameMarks(last.marks, run.marks)) {
      out[out.length - 1] = { ...last, text: last.text + run.text };
    } else {
      out.push(run);
    }
  }
  return out;
}

function sameMarks(a: TextRun["marks"], b: TextRun["marks"]): boolean {
  const x = a ?? [];
  const y = b ?? [];
  return x.length === y.length && x.every((m, i) => m === y[i]);
}
