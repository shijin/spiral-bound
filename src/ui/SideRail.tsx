import type { ComponentType } from "react";
import { PRODUCT_NAME } from "../config/product";
import { CharactersIcon, DraftsIcon, GlossaryIcon, NotesIcon, ScriptIcon, StoriesIcon, ThemeIcon, TitleIcon } from "./icons";

export type View = "stories" | "script" | "characters" | "notes" | "title" | "drafts";

const ITEMS: { view: View; label: string; name: string; Icon: ComponentType }[] = [
  { view: "stories", label: "Stories", name: "My Stories", Icon: StoriesIcon },
  { view: "script", label: "Script", name: "Script", Icon: ScriptIcon },
  { view: "characters", label: "Cast", name: "Characters", Icon: CharactersIcon },
  { view: "notes", label: "Notes", name: "Notebook", Icon: NotesIcon },
  { view: "title", label: "Title", name: "Title page", Icon: TitleIcon },
  { view: "drafts", label: "Drafts", name: "Drafts", Icon: DraftsIcon },
];

const initials = PRODUCT_NAME.split(/\s+/)
  .map((w) => w[0])
  .join("")
  .slice(0, 2)
  .toUpperCase();

function toggleTheme() {
  const root = document.documentElement;
  root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
}

const itemClass = (active: boolean) =>
  "flex w-14 flex-col items-center gap-1 rounded-lg py-2 text-caption transition-colors " +
  (active ? "bg-rail-card-active text-rail-text [&_svg]:text-highlight" : "text-rail-muted hover:bg-rail-card hover:text-rail-text");

// The dark strip down the left edge: the app's main places, always in reach.
export function SideRail(props: {
  view: View;
  onChange: (view: View) => void;
  glossaryOpen: boolean;
  onToggleGlossary: () => void;
}) {
  const { view, onChange } = props;
  return (
    <nav aria-label="Views" className="flex w-16 shrink-0 flex-col items-center gap-1 bg-rail py-3">
      <div
        aria-hidden="true"
        className="mb-3 grid size-9 place-items-center rounded-lg bg-highlight text-label font-bold text-rail"
      >
        {initials}
      </div>
      {ITEMS.map(({ view: v, label, name, Icon }) => (
        <button
          key={v}
          type="button"
          aria-label={name}
          aria-current={view === v ? "page" : undefined}
          className={itemClass(view === v)}
          onClick={() => onChange(v)}
        >
          <Icon />
          {label}
        </button>
      ))}
      {/* Opens beside whatever is on screen, rather than replacing it. */}
      <button
        type="button"
        aria-label="Glossary"
        aria-pressed={props.glossaryOpen}
        className={itemClass(props.glossaryOpen)}
        onClick={props.onToggleGlossary}
      >
        <GlossaryIcon />
        Glossary
      </button>
      <div className="flex-1" />
      <button type="button" aria-label="Toggle light and dark" className={itemClass(false)} onClick={toggleTheme}>
        <ThemeIcon />
        Theme
      </button>
    </nav>
  );
}
