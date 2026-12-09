import type { ComponentType } from "react";
import { PRODUCT_NAME } from "../config/product";
import { toggleTheme } from "./theme";
import { CharactersIcon, DraftsIcon, GlossaryIcon, InstallIcon, LabIcon, NotesIcon, ReviewIcon, ScriptIcon, StoriesIcon, StoryIcon, StructureIcon, ThemeIcon, TitleIcon } from "./icons";

export type View = "stories" | "script" | "structure" | "story" | "lab" | "characters" | "notes" | "title" | "drafts" | "review";

const ITEMS: { view: View; label: string; name: string; Icon: ComponentType }[] = [
  { view: "stories", label: "Stories", name: "My Stories", Icon: StoriesIcon },
  { view: "script", label: "Script", name: "Script", Icon: ScriptIcon },
  { view: "structure", label: "Structure", name: "Structure", Icon: StructureIcon },
  { view: "story", label: "Story", name: "Story", Icon: StoryIcon },
  { view: "lab", label: "Lab", name: "Scene Lab overview", Icon: LabIcon },
  // Each name starts from the label on screen, so people who use voice
  // control can say what they see.
  { view: "characters", label: "Cast", name: "Cast and characters", Icon: CharactersIcon },
  { view: "notes", label: "Notes", name: "Notes: Notebook", Icon: NotesIcon },
  { view: "title", label: "Title", name: "Title page", Icon: TitleIcon },
  { view: "drafts", label: "Drafts", name: "Drafts", Icon: DraftsIcon },
  { view: "review", label: "Review", name: "Review", Icon: ReviewIcon },
];

const initials = PRODUCT_NAME.split(/\s+/)
  .map((w) => w[0])
  .join("")
  .slice(0, 2)
  .toUpperCase();

// The active item gets a lit card, an orange icon and a small bar at the rail's edge.
const itemClass = (active: boolean) =>
  "relative flex w-13 flex-col items-center gap-1 rounded-xl py-2 text-micro font-medium transition-all duration-200 ease-(--ease-out-soft) " +
  "before:absolute before:top-1/2 before:-left-1.5 before:h-0 before:w-[3px] before:-translate-y-1/2 before:rounded-full before:bg-highlight before:transition-all before:duration-300 " +
  "[&_svg]:size-[1.125rem] [&_svg]:transition-transform [&_svg]:duration-200 " +
  (active
    ? "bg-rail-card-active text-rail-text before:h-6 [&_svg]:text-highlight"
    : "text-rail-muted hover:bg-rail-card hover:text-rail-text hover:[&_svg]:-translate-y-px");

// The dark strip down the left edge: the app's main places, always in reach.
export function SideRail(props: {
  view: View;
  onChange: (view: View) => void;
  glossaryOpen: boolean;
  onToggleGlossary: () => void;
  /** Set when the browser lets the app install itself from its own button. */
  onInstall?: (() => void) | null;
}) {
  const { view, onChange } = props;
  return (
    <nav aria-label="Views" className="flex w-16 shrink-0 flex-col items-center gap-1 border-r border-rail-border bg-rail py-3">
      <div
        aria-hidden="true"
        className="mb-3 grid size-9 place-items-center rounded-xl bg-highlight text-caption font-extrabold tracking-tight text-white shadow-lg shadow-highlight/40"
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
      {props.onInstall ? (
        <button type="button" aria-label="Install the app" className={itemClass(false)} onClick={props.onInstall}>
          <InstallIcon />
          Install
        </button>
      ) : null}
      <button type="button" aria-label="Theme: switch light and dark" className={itemClass(false)} onClick={toggleTheme}>
        <ThemeIcon />
        Theme
      </button>
    </nav>
  );
}
