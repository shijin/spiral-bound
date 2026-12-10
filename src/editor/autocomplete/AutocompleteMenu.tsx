import { createPortal } from "react-dom";
import { useEditorState, type Editor } from "@tiptap/react";
import { acceptSuggestion, autocompleteKey, isOpen } from "./Autocomplete";

// The small list under the cursor while typing a character name or a
// scene heading. Arrow keys move, Enter or Tab picks, Escape closes.
export function AutocompleteMenu({ editor }: { editor: Editor | null }) {
  const view = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      if (!e) return null;
      const s = autocompleteKey.getState(e.state) ?? null;
      if (!isOpen(s)) return null;
      const at = e.view.coordsAtPos(s.from);
      return { items: s.items, index: s.index, left: at.left, top: at.bottom };
    },
    equalityFn: (a, b) => JSON.stringify(a) === JSON.stringify(b),
  });

  if (!editor || !view) return null;

  // Drawn straight into the body: the page sits inside a moved (transformed)
  // box, which would place a "fixed" list far off screen in a long script.
  return createPortal(
    <ul
      role="listbox"
      aria-label="Suggestions"
      className="fixed z-30 min-w-40 rounded-md border border-border-strong bg-bg-elevated py-1 font-screenplay text-screenplay shadow"
      style={{ left: view.left, top: view.top + 4 }}
    >
      {view.items.map((item, i) => (
        <li
          key={item}
          role="option"
          aria-selected={i === view.index}
          // Keep focus in the page so the cursor stays put.
          onMouseDown={(e) => {
            e.preventDefault();
            acceptSuggestion(i)(editor.state, editor.view.dispatch);
          }}
          className={
            "cursor-pointer px-3 py-0.5 " +
            (i === view.index ? "bg-accent text-bg" : "text-text-primary hover:bg-accent-subtle")
          }
        >
          {item}
        </li>
      ))}
    </ul>,
    document.body,
  );
}
