import { useEditorState, type Editor } from "@tiptap/react";
import { ELEMENT_TYPES, type ElementType } from "../core/model/screenplay";
import { addOrSetElement } from "./keys/commands";

const LABELS: Record<ElementType, string> = {
  sceneHeading: "Scene",
  action: "Action",
  character: "Character",
  parenthetical: "Parenthetical",
  dialogue: "Dialogue",
  transition: "Transition",
  shot: "Shot",
};

const HINTS: Record<ElementType, string> = {
  sceneHeading: "Scene heading, for example INT. HOUSE - DAY",
  action: "What we see and hear",
  character: "Who speaks",
  parenthetical: "How a line is said",
  dialogue: "What is said",
  transition: "For example CUT TO:",
  shot: "A specific camera shot",
};

type Props = { editor: Editor | null };

// The bar above the page. It shows which element the cursor is in, and
// clicking a button adds that element, for writers who prefer the mouse
// to Tab and Enter.
export function ElementToolbar({ editor }: Props) {
  const current = useEditorState({
    editor,
    selector: ({ editor: e }) => e?.state.selection.$from.parent.type.name ?? null,
  });

  return (
    <div
      role="toolbar"
      aria-label="Screenplay elements"
      className="sticky top-0 z-10 flex flex-wrap justify-center gap-1 border-b border-border-subtle bg-bg-elevated px-3 py-2"
    >
      {ELEMENT_TYPES.map((type) => {
        const active = current === type;
        return (
          <button
            key={type}
            type="button"
            title={HINTS[type]}
            aria-pressed={active}
            disabled={!editor}
            // Keep focus in the page so the cursor does not jump away.
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              if (!editor) return;
              addOrSetElement(type)(editor.state, editor.view.dispatch);
              editor.view.focus();
            }}
            className={
              "rounded-md px-3 py-1.5 text-label " +
              (active
                ? "bg-accent text-bg"
                : "text-text-secondary hover:bg-accent-subtle hover:text-text-primary")
            }
          >
            {LABELS[type]}
          </button>
        );
      })}
    </div>
  );
}
