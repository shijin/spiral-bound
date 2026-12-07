import { useEffect, useState } from "react";
import type { Editor } from "@tiptap/react";
import type { Page } from "../../core/layout/paginate";
import { fromEditorDoc } from "../convert/convert";
import { LayoutClient, type LayoutOptions } from "./LayoutClient";

const DELAY_MS = 250;

export type LayoutState = {
  pages: Page[];
  /** Page number on which each element starts. */
  pageOf: Map<string, number>;
};

function indexPages(pages: Page[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const p of pages) for (const l of p.lines) if (l.elementId && !map.has(l.elementId)) map.set(l.elementId, p.number);
  return map;
}

/** Keeps the page layout up to date as the writer types, without blocking. */
export function useLayout(editor: Editor | null, options: LayoutOptions): LayoutState | null {
  const [state, setState] = useState<LayoutState | null>(null);
  const { spec, showMoreContinued, sceneNumbers } = options;

  useEffect(() => {
    if (!editor) return;
    const client = new LayoutClient((result) => setState({ pages: result.pages, pageOf: indexPages(result.pages) }));
    let timer: ReturnType<typeof setTimeout> | undefined;

    const run = () => {
      const { elements } = fromEditorDoc(editor.getJSON());
      client.request(elements, { spec, showMoreContinued, sceneNumbers });
    };
    // Wait for a pause in typing rather than laying out every keystroke.
    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(run, DELAY_MS);
    };

    run();
    editor.on("update", schedule);
    return () => {
      clearTimeout(timer);
      editor.off("update", schedule);
      client.dispose();
    };
  }, [editor, spec, showMoreContinued, sceneNumbers]);

  return state;
}
