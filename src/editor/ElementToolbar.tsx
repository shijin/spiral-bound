import { useState } from "react";
import { useEditorState, type Editor } from "@tiptap/react";
import { ELEMENT_TYPES, type ElementType } from "../core/model/screenplay";
import { addOrSetElement } from "./keys/commands";
import { ELEMENT_SHORTCUTS, KEY_HELP, showKeys } from "./keys/keymap";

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

type Props = {
  editor: Editor | null;
  /** Such as "Page 3 of 120". Empty until the first layout is ready. */
  pageLabel?: string;
};

// The bar above the page. It shows which element the cursor is in, and
// clicking a button adds that element, for writers who prefer the mouse
// to Tab and Enter.
export function ElementToolbar({ editor, pageLabel }: Props) {
  const [helpOpen, setHelpOpen] = useState(false);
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
            title={`${HINTS[type]} (${showKeys(ELEMENT_SHORTCUTS[type])})`}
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
      <span aria-live="polite" className="ml-4 self-center text-caption text-text-secondary tabular-nums">
        {pageLabel ?? ""}
      </span>
      <button
        type="button"
        aria-expanded={helpOpen}
        onClick={() => setHelpOpen((open) => !open)}
        className="ml-2 rounded-md border border-border-subtle px-3 py-1.5 text-label text-text-secondary hover:text-text-primary"
      >
        Keys
      </button>
      {helpOpen ? (
        <div
          role="dialog"
          aria-label="Keyboard shortcuts"
          className="absolute top-full right-3 mt-1 w-96 rounded-md border border-border-strong bg-bg-elevated p-3 shadow"
        >
          <table className="w-full text-caption">
            <tbody>
              {KEY_HELP.map((k) => (
                <tr key={k.keys}>
                  <td className="py-0.5 pr-3 font-semibold whitespace-nowrap">{k.keys}</td>
                  <td className="py-0.5 text-text-secondary">{k.does}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}
