import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Node as PMNode } from "@tiptap/pm/model";
import { createPortal } from "react-dom";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import { UndoRedo } from "@tiptap/extensions";
import { PAGE_LAYOUTS, type PageSpecId } from "../core/layout/pageSpec";
import type { SceneNumberMode } from "../core/model/project";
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
import { SmartPaste } from "./paste/SmartPaste";
import { SmartInput } from "./smart/SmartInput";
import { Autocomplete } from "./autocomplete/Autocomplete";
import { AutocompleteMenu } from "./autocomplete/AutocompleteMenu";
import { SceneCards, type SceneMetaChange } from "./scenes/SceneCards";
import { planSceneMove, type SceneMeta } from "./scenes/sceneMeta";
import type { Sequence } from "./scenes/sequences";
import { linesOf, listScenes, sceneAt, type SceneCard } from "./scenes/sceneList";
import { SceneNumbers, sceneNumbersKey } from "./scenes/SceneNumbers";
import { LineFlagTags, lineFlagTagsKey } from "./scenes/LineFlagTags";
import { CommentMarks, commentMarksKey } from "./review/CommentMarks";
import { flagTag } from "../features/sceneLab/lineFlags";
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
  /** Where the scene cards go. */
  scenesTarget?: HTMLElement | null;
  /** Which page margins show scene numbers. */
  sceneNumbers?: SceneNumberMode;
  /** Shows the script without letting it be changed, for example while another tab has it open. */
  readOnly?: boolean;
  /** Synopsis and colour for each scene card, by heading id. */
  sceneMeta?: ReadonlyMap<string, SceneMeta>;
  onSceneMetaChange?: (sceneId: string, change: SceneMetaChange) => void;
  onSceneNumbersChange?: (mode: SceneNumberMode) => void;
  /** Named runs of scenes shown in the scene list. */
  sequences?: readonly Sequence[];
  onSequencesChange?: (next: Sequence[]) => void;
  /** A tent peg name to show on a scene's card, by heading id. */
  pegBadges?: ReadonlyMap<string, string>;
  /** Which Scene Lab sections are started, by heading id, for dots on the cards. */
  labProgress?: ReadonlyMap<string, readonly boolean[]>;
  /** The writer's line flags, by element id, shown as tags beside the lines. */
  lineFlags?: ReadonlyMap<string, readonly string[]>;
  /** How many open review comments each line has, by element id, shown as a highlight and a count. */
  commentCounts?: ReadonlyMap<string, number>;
  /** Called when the writer presses a line's comment count. */
  onOpenLineComments?: (elementId: string) => void;
  /** Hears about the scenes, their pages and where the cursor is, for the Structure view. */
  onOutline?: (outline: ScriptOutline) => void;
  /** Asks the editor to go to a scene. The count lets the same scene be asked for twice. */
  jumpTo?: { sceneId: string; count: number } | null;
};

export type ScriptOutline = {
  readonly cards: readonly SceneCard[];
  readonly totalPages: number;
  readonly currentPage: number;
  /** The scene the cursor is in. */
  readonly currentSceneId: string | null;
  /** The line the cursor is in, and who speaks it when it is part of a speech. */
  readonly currentLine: CurrentLineInfo | null;
};

export type CurrentLineInfo = {
  readonly id: string;
  readonly type: string;
  readonly text: string;
  readonly speaker: string | null;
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
  scenesTarget = null,
  sceneNumbers = "off",
  readOnly = false,
  sceneMeta,
  onSceneMetaChange,
  onSceneNumbersChange,
  sequences,
  onSequencesChange,
  pegBadges,
  onOutline,
  labProgress,
  lineFlags,
  commentCounts,
  onOpenLineComments,
  jumpTo = null,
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
    extensions: [...screenplaySchemaExtensions, ScreenplayKeys, SmartInput, SmartPaste, Autocomplete, UniqueIds, PageBreaks, CurrentLine, SceneNumbers, LineFlagTags, CommentMarks, UndoRedo],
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

  // Switching read only on or off is not a change to the script, so no update is sent.
  useEffect(() => {
    editor?.setEditable(!readOnly, false);
  }, [editor, readOnly]);

  const layout = useLayout(editor, { spec: pageSpec, showMoreContinued: true, sceneNumbers: false });

  // Draw the latest page breaks. Not an undo step, since nothing in the
  // script changed.
  useEffect(() => {
    if (!editor || !layout) return;
    const markers = breakMarkers(layout.pages, PAGE_LAYOUTS[pageSpec].linesPerPage);
    editor.view.dispatch(editor.state.tr.setMeta(pageBreaksKey, markers).setMeta("addToHistory", false));
  }, [editor, layout, pageSpec]);
  // One card per scene, refreshed with each page layout.
  const cards = useMemo(() => (editor ? listScenes(linesOf(editor.state.doc), layout?.pageOf) : []), [editor, layout]);
  // Which top-level element the cursor is in, to mark the scene being written.
  const cursorIndex = useEditorState({
    editor,
    selector: ({ editor: e }) => e?.state.selection.$from.index(0) ?? 0,
  });
  const currentScene = sceneAt(cards, cursorIndex ?? 0);
  const currentSceneId = currentScene?.id ?? null;
  // The id of the line the cursor is in. A string, so the editor only re-renders when it changes.
  const currentLineId = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      if (!e) return null;
      const { $from } = e.state.selection;
      return $from.depth > 0 ? String($from.node(1).attrs.id ?? "") || null : null;
    },
  });

  // Line flag tags beside the lines. Not an undo step.
  useEffect(() => {
    if (!editor) return;
    const tags = new Map<string, string>();
    for (const [id, keys] of lineFlags ?? []) if (keys.length > 0) tags.set(id, flagTag(keys));
    editor.view.dispatch(editor.state.tr.setMeta(lineFlagTagsKey, tags).setMeta("addToHistory", false));
  }, [editor, lineFlags]);

  // Review comment highlights. Kept in a ref so a new callback each render
  // does not rebuild the marks.
  const onOpenCommentsRef = useRef(onOpenLineComments);
  useEffect(() => {
    onOpenCommentsRef.current = onOpenLineComments;
  }, [onOpenLineComments]);
  useEffect(() => {
    if (!editor) return;
    const input = { counts: commentCounts ?? new Map<string, number>(), onOpen: (id: string) => onOpenCommentsRef.current?.(id) };
    editor.view.dispatch(editor.state.tr.setMeta(commentMarksKey, input).setMeta("addToHistory", false));
  }, [editor, commentCounts]);

  // Scene numbers in the margins, when the project shows them. Not an undo step.
  useEffect(() => {
    if (!editor) return;
    const numbers = new Map(sceneNumbers === "off" ? [] : cards.map((c) => [c.id, c.number] as const));
    editor.view.dispatch(editor.state.tr.setMeta(sceneNumbersKey, numbers).setMeta("addToHistory", false));
  }, [editor, cards, sceneNumbers]);

  /** Puts the cursor at the start of a scene and brings it into view. */
  const goToScene = useCallback(
    (card: SceneCard) => {
      if (!editor) return;
      let at: number | null = null;
      editor.state.doc.forEach((node, pos) => {
        if (at === null && node.attrs.id === card.id) at = pos;
      });
      if (at === null) return;
      editor.chain().focus().setTextSelection(at + 1).run();
      const dom = editor.view.nodeDOM(at);
      if (dom instanceof HTMLElement) dom.scrollIntoView({ block: "center" });
    },
    [editor],
  );

  /** Moves a whole scene, heading and all, in front of another. One undo step. */
  const moveScene = useCallback(
    (sceneId: string, beforeId: string | null) => {
      if (!editor || readOnly) return;
      const { doc } = editor.state;
      const lines: { id: string; type: string }[] = [];
      const starts: number[] = [];
      doc.forEach((node, pos) => {
        lines.push({ id: String(node.attrs.id ?? ""), type: node.type.name });
        starts.push(pos);
      });
      starts.push(doc.content.size);
      const plan = planSceneMove(lines, sceneId, beforeId);
      if (!plan) return;
      const from = starts[plan.from]!;
      const to = starts[plan.to]!;
      const at = starts[plan.before]!;
      const moved = doc.slice(from, to).content;
      const tr = editor.state.tr.delete(from, to);
      const landing = tr.mapping.map(at);
      tr.insert(landing, moved);
      editor.view.dispatch(tr);
      // The cursor follows the scene, so its card stays marked.
      editor.chain().focus().setTextSelection(landing + 1).run();
      const dom = editor.view.nodeDOM(landing);
      if (dom instanceof HTMLElement) dom.scrollIntoView({ block: "center" });
    },
    [editor, readOnly],
  );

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
  // Tell the app about the scenes and pages, for views outside the editor.
  const onOutlineRef = useRef(onOutline);
  useEffect(() => {
    onOutlineRef.current = onOutline;
  }, [onOutline]);
  const totalPages = layout?.pages.length ?? 0;
  useEffect(() => {
    onOutlineRef.current?.({
      cards,
      totalPages,
      currentPage: page ?? 1,
      currentSceneId,
      currentLine: editor && currentLineId ? describeLine(editor.state.doc, currentLineId) : null,
    });
  }, [editor, cards, totalPages, page, currentSceneId, currentLineId]);

  // A request from elsewhere in the app, such as a pinned tent peg, to show a scene.
  useEffect(() => {
    if (!jumpTo) return;
    const card = cards.find((c) => c.id === jumpTo.sceneId);
    if (card) goToScene(card);
    // Only a new request moves the cursor, not a new layout.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jumpTo]);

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
      {toolbarTarget ? createPortal(<ElementToolbar editor={editor} readOnly={readOnly} />, toolbarTarget) : null}
      {statusTarget ? createPortal(status, statusTarget) : null}
      {scenesTarget
        ? createPortal(
            <SceneCards
              cards={cards}
              currentId={currentScene?.id ?? null}
              onPick={goToScene}
              meta={sceneMeta}
              onMetaChange={onSceneMetaChange}
              onMove={moveScene}
              sceneNumbers={sceneNumbers}
              onSceneNumbersChange={onSceneNumbersChange}
              readOnly={readOnly}
              sequences={sequences}
              onSequencesChange={onSequencesChange}
              badges={pegBadges}
              progress={labProgress}
            />,
            scenesTarget,
          )
        : null}
      <div className={`sp-desk sp-numbers-${sceneNumbers}`}>
        <EditorContent editor={editor} />
        <AutocompleteMenu editor={editor} />
      </div>
    </div>
  );
}

/** The line with this id, with the cue of the speech it belongs to. */
function describeLine(doc: PMNode, id: string): CurrentLineInfo | null {
  let index = -1;
  doc.forEach((node, _offset, i) => {
    if (index === -1 && node.attrs.id === id) index = i;
  });
  if (index === -1) return null;
  const node = doc.child(index);
  const type = node.type.name;
  let speaker: string | null = null;
  if (type === "dialogue" || type === "parenthetical" || type === "character") {
    for (let i = index; i >= 0; i--) {
      const before = doc.child(i);
      if (before.type.name === "character") {
        speaker = before.textContent.trim() || null;
        break;
      }
      if (before.type.name !== "dialogue" && before.type.name !== "parenthetical") break;
    }
  }
  return { id, type, text: node.textContent, speaker };
}
