import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import { UndoRedo } from "@tiptap/extensions";
import { PAGE_LAYOUTS, type PageSpecId } from "../core/layout/pageSpec";
import type { ScreenplayElement } from "../core/model/screenplay";
import { breakMarkers } from "./layout/breakMarkers";
import { PageBreaks, pageBreaksKey } from "./layout/PageBreaks";
import { CurrentLine } from "./layout/CurrentLine";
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
  /** Where in the app's top bar the element buttons go. */
  toolbarTarget?: HTMLElement | null;
  /** Where in the app's status bar the page and word count go. */
  statusTarget?: HTMLElement | null;
};

const WORDS = /\S+/g;

// The writing surface. Enter and Tab move between elements; saving
// arrives in a later step.
export function ScriptEditor({
  initialElements,
  pageSpec = "us-letter",
  onDocChange,
  autoFocus = false,
  toolbarTarget = null,
  statusTarget = null,
}: Props) {
  // Converted once on first render. After that the editor owns the text,
  // so later prop changes are ignored on purpose.
  const [content] = useState(() => toEditorDoc(initialElements));
  // Kept in a ref so the editor, created once, always calls the latest one.
  const onDocChangeRef = useRef(onDocChange);
  useEffect(() => {
    onDocChangeRef.current = onDocChange;
  }, [onDocChange]);

  const editor = useEditor({
    extensions: [...screenplaySchemaExtensions, ScreenplayKeys, SmartInput, Autocomplete, UniqueIds, PageBreaks, CurrentLine, UndoRedo],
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
  // Counted when the pages are laid out, a moment after typing pauses, rather than on every key.
  const words = useMemo(() => {
    if (!layout || !editor) return null;
    const { doc } = editor.state;
    return doc.textBetween(0, doc.content.size, " ").match(WORDS)?.length ?? 0;
  }, [layout, editor]);
  const status = (
    <>
      <span aria-live="polite" className="tabular-nums">
        {pageLabel}
      </span>
      {words === null ? null : <span className="tabular-nums">{words.toLocaleString()} words</span>}
    </>
  );

  return (
    <div>
      {toolbarTarget ? createPortal(<ElementToolbar editor={editor} />, toolbarTarget) : null}
      {statusTarget ? createPortal(status, statusTarget) : null}
      <div className="sp-desk">
        <EditorContent editor={editor} />
        <AutocompleteMenu editor={editor} />
      </div>
    </div>
  );
}
