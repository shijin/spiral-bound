import { useEffect, useRef, useState } from "react";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import { UndoRedo } from "@tiptap/extensions";
import { PAGE_LAYOUTS, type PageSpecId } from "../core/layout/pageSpec";
import type { ScreenplayElement } from "../core/model/screenplay";
import { breakMarkers } from "./layout/breakMarkers";
import { PageBreaks, pageBreaksKey } from "./layout/PageBreaks";
import { useLayout } from "./layout/useLayout";
import { screenplaySchemaExtensions } from "./schema/nodes";
import { fromEditorDoc, toEditorDoc } from "./convert/convert";
import { ScreenplayKeys } from "./keys/ScreenplayKeys";
import { ElementToolbar } from "./ElementToolbar";
import { UniqueIds } from "./ids/UniqueIds";
import { splitLineBreaks } from "./paste/splitLineBreaks";
import { SmartInput } from "./smart/SmartInput";
import { Autocomplete } from "./autocomplete/Autocomplete";
import { AutocompleteMenu } from "./autocomplete/AutocompleteMenu";
import "./editor.css";

type Props = {
  initialElements: readonly ScreenplayElement[];
  pageSpec?: PageSpecId;
  /**
   * Called on every change with a way to read the script. Reading is left
   * to the caller, so it only costs time when a save actually happens.
   */
  onDocChange?: (readElements: () => ScreenplayElement[]) => void;
  /** Put the cursor at the start straight away, for example after a file was opened. */
  autoFocus?: boolean;
};

// The writing surface. Enter and Tab move between elements; saving
// arrives in a later step.
export function ScriptEditor({ initialElements, pageSpec = "us-letter", onDocChange, autoFocus = false }: Props) {
  // Converted once on first render. After that the editor owns the text,
  // so later prop changes are ignored on purpose.
  const [content] = useState(() => toEditorDoc(initialElements));
  // Kept in a ref so the editor, created once, always calls the latest one.
  const onDocChangeRef = useRef(onDocChange);
  useEffect(() => {
    onDocChangeRef.current = onDocChange;
  }, [onDocChange]);

  const editor = useEditor({
    extensions: [...screenplaySchemaExtensions, ScreenplayKeys, SmartInput, Autocomplete, UniqueIds, PageBreaks, UndoRedo],
    content,
    autofocus: autoFocus ? "start" : false,
    onUpdate: ({ editor: e }) => {
      onDocChangeRef.current?.(() => fromEditorDoc(e.getJSON()).elements);
    },
    editorProps: {
      transformPastedHTML: splitLineBreaks,
      attributes: {
        class: "sp-page",
        spellcheck: "true",
        "aria-label": "Screenplay",
      },
    },
  });

  const layout = useLayout(editor, { spec: pageSpec, showMoreContinued: true, sceneNumbers: false });

  // Draw the latest page breaks. Not an undo step, since nothing in the
  // script changed.
  useEffect(() => {
    if (!editor || !layout) return;
    const markers = breakMarkers(layout.pages, PAGE_LAYOUTS[pageSpec].linesPerPage);
    editor.view.dispatch(editor.state.tr.setMeta(pageBreaksKey, markers).setMeta("addToHistory", false));
  }, [editor, layout, pageSpec]);
  // The id of the element the cursor is in, to say which page it is on.
  const cursorId = useEditorState({
    editor,
    selector: ({ editor: e }) => (e?.state.selection.$from.parent.attrs.id as string | null | undefined) ?? null,
  });
  const page = cursorId ? layout?.pageOf.get(cursorId) : undefined;
  const pageLabel = layout ? `Page ${page ?? 1} of ${layout.pages.length}` : "";

  return (
    <div>
      <ElementToolbar editor={editor} pageLabel={pageLabel} />
      <div className="sp-desk">
        <EditorContent editor={editor} />
        <AutocompleteMenu editor={editor} />
      </div>
    </div>
  );
}
