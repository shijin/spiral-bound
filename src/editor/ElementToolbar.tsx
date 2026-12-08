import { useState, type ReactNode } from "react";
import { useEditorState, type Editor } from "@tiptap/react";
import { ELEMENT_TYPES, type ElementType } from "../core/model/screenplay";
import { addOrSetElement } from "./keys/commands";
import { ELEMENT_SHORTCUTS, KEY_HELP, showKeys } from "./keys/keymap";
import {
  ActionIcon,
  CharacterIcon,
  DialogueIcon,
  KeysIcon,
  ParenIcon,
  SceneIcon,
  ShotIcon,
  TransitionIcon,
} from "../ui/icons";
import { Tip } from "../ui/Tip";

const ELEMENT_ICONS: Record<ElementType, () => ReactNode> = {
  sceneHeading: SceneIcon,
  action: ActionIcon,
  character: CharacterIcon,
  parenthetical: ParenIcon,
  dialogue: DialogueIcon,
  transition: TransitionIcon,
  shot: ShotIcon,
};

const LABELS: Record<ElementType, string> = {
  sceneHeading: "Scene",
  action: "Action",
  character: "Character",
  parenthetical: "Paren",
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
  /** Greys the buttons out while the script cannot be changed. */
  readOnly?: boolean;
};

// The element buttons in the top bar. They show which element the cursor
// is in, and clicking one adds that element, for writers who prefer the
// mouse to Tab and Enter.
export function ElementToolbar({ editor, readOnly = false }: Props) {
  const [helpOpen, setHelpOpen] = useState(false);
  const current = useEditorState({
    editor,
    selector: ({ editor: e }) => e?.state.selection.$from.parent.type.name ?? null,
  });
  const index = ELEMENT_TYPES.indexOf(current as ElementType);

  return (
    <div
      role="toolbar"
      aria-label="Screenplay elements"
      className="relative flex items-center gap-0.5 rounded-xl border border-border-subtle bg-bg-sunken p-1 shadow-lg shadow-black/10"
    >
      {/* One soft marker that glides to the element the cursor is in. */}
      <span
        aria-hidden="true"
        className={
          "pointer-events-none absolute top-1 left-1 h-8 w-9 rounded-lg bg-accent-subtle transition-[translate,opacity] duration-300 ease-(--ease-out-soft) " +
          (index < 0 ? "opacity-0" : "opacity-100")
        }
        style={{ translate: `${Math.max(index, 0) * 2.375}rem 0` }}
      />
      {ELEMENT_TYPES.map((type) => {
        const active = current === type;
        const ElementIcon = ELEMENT_ICONS[type];
        return (
          <button
            key={type}
            type="button"
            aria-label={LABELS[type]}
            aria-description={HINTS[type]}
            aria-pressed={active}
            disabled={!editor || readOnly}
            // Keep focus in the page so the cursor does not jump away.
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              if (!editor) return;
              addOrSetElement(type)(editor.state, editor.view.dispatch);
              editor.view.focus();
            }}
            className={
              "group/tip relative grid h-8 w-9 place-items-center rounded-lg transition-colors duration-150 disabled:opacity-40 " +
              (active ? "text-accent" : "text-text-secondary hover:bg-bg-elevated hover:text-text-primary")
            }
          >
            <ElementIcon />
            <Tip label={LABELS[type]} keys={showKeys(ELEMENT_SHORTCUTS[type])} />
          </button>
        );
      })}
      <span className="mx-1 h-5 w-px bg-border-strong" aria-hidden="true" />
      <button
        type="button"
        aria-label="Keys"
        aria-expanded={helpOpen}
        onClick={() => setHelpOpen((open) => !open)}
        className={
          "group/tip relative grid h-8 w-9 place-items-center rounded-lg transition-colors duration-150 hover:bg-bg-elevated hover:text-text-primary " +
          (helpOpen ? "bg-bg-elevated text-text-primary" : "text-text-secondary")
        }
      >
        <KeysIcon />
        <Tip label="Keyboard shortcuts" />
      </button>
      {helpOpen ? (
        <div
          role="dialog"
          aria-label="Keyboard shortcuts"
          className="absolute top-full right-0 z-20 mt-2 w-96 origin-top-right animate-pop-in rounded-xl border border-border-strong bg-bg-elevated p-3 shadow-2xl"
        >
          <table className="w-full text-caption">
            <tbody>
              {KEY_HELP.map((k) => (
                <tr key={k.keys}>
                  <td className="py-1 pr-3 font-semibold whitespace-nowrap">{k.keys}</td>
                  <td className="py-1 text-text-secondary">{k.does}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}
