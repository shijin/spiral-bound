import type { ReactNode } from "react";

// Small line icons drawn for this app, 24 units square, in the current text colour.
function Icon({ children }: { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="size-5 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  );
}

export const StoriesIcon = () => (
  <Icon>
    <path d="M4 6h16M4 12h16M4 18h10" />
  </Icon>
);
export const ScriptIcon = () => (
  <Icon>
    <path d="M7 3h8l4 4v14H7z" />
    <path d="M10 11h6M10 15h6" />
  </Icon>
);
export const CharactersIcon = () => (
  <Icon>
    <circle cx="9" cy="8" r="3.5" />
    <path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6" />
    <path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14c2 .8 3 3 3 6" />
  </Icon>
);
export const TitleIcon = () => (
  <Icon>
    <rect x="5" y="3" width="14" height="18" rx="1" />
    <path d="M9 9h6" />
  </Icon>
);
export const DraftsIcon = () => (
  <Icon>
    <circle cx="12" cy="12" r="8" />
    <path d="M12 8v4l3 2" />
  </Icon>
);
export const ThemeIcon = () => (
  <Icon>
    <path d="M20 14A8 8 0 1 1 10 4a6 6 0 0 0 10 10z" />
  </Icon>
);
export const OpenIcon = () => (
  <Icon>
    <path d="M3 7h6l2 2h10v10H3z" />
  </Icon>
);
export const SaveIcon = () => (
  <Icon>
    <path d="M5 3h11l3 3v15H5z" />
    <path d="M8 3v5h8" />
  </Icon>
);
export const ExportIcon = () => (
  <Icon>
    <path d="M12 3v12M7 10l5 5 5-5M5 21h14" />
  </Icon>
);
export const KeysIcon = () => (
  <Icon>
    <rect x="3" y="6" width="18" height="12" rx="2" />
    <path d="M7 10h.01M11 10h.01M15 10h.01M7 14h10" />
  </Icon>
);

/* One icon per screenplay element, for the element toolbar. */
export const SceneIcon = () => (
  <Icon>
    <rect x="3" y="5" width="18" height="14" rx="2" />
    <path d="M3 9h18" />
  </Icon>
);
export const ActionIcon = () => (
  <Icon>
    <path d="M5 7h14M5 12h14M5 17h9" />
  </Icon>
);
export const CharacterIcon = () => (
  <Icon>
    <circle cx="12" cy="8" r="4" />
    <path d="M4 21c1-4 4-6 8-6s7 2 8 6" />
  </Icon>
);
export const ParenIcon = () => (
  <Icon>
    <path d="M9 4c-3 4-3 12 0 16M15 4c3 4 3 12 0 16" />
  </Icon>
);
export const DialogueIcon = () => (
  <Icon>
    <path d="M4 5h16v11H9l-5 4z" />
  </Icon>
);
export const TransitionIcon = () => (
  <Icon>
    <path d="M4 8h13l-3-3M20 16H7l3 3" />
  </Icon>
);
export const ShotIcon = () => (
  <Icon>
    <rect x="3" y="7" width="12" height="10" rx="2" />
    <path d="M15 10l6-3v10l-6-3" />
  </Icon>
);
export const ChevronDownIcon = () => (
  <Icon>
    <path d="M6 9l6 6 6-6" />
  </Icon>
);
export const GlossaryIcon = () => (
  <Icon>
    <path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5z" />
    <path d="M5 19.5A1.5 1.5 0 0 0 6.5 21H19v-3" />
    <path d="M9 7.5h6M9 11h4" />
  </Icon>
);
export const NotesIcon = () => (
  <Icon>
    <path d="M6 3h9l4 4v14H6z" />
    <path d="M9 10h7M9 13.5h7M9 17h4" />
    <path d="M15 3v4h4" />
  </Icon>
);
export const CloseIcon = () => (
  <Icon>
    <path d="M6 6l12 12M18 6L6 18" />
  </Icon>
);
export const PencilIcon = () => (
  <Icon>
    <path d="M4 20h4L19 9l-4-4L4 16z" />
    <path d="M13.5 6.5l4 4" />
  </Icon>
);
export const SaveAsIcon = () => (
  <Icon>
    <path d="M14 21H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h10l4 4v5" />
    <path d="M8 3v5h7M18 15v6M15 18h6" />
  </Icon>
);
export const StructureIcon = () => (
  <Icon>
    <path d="M3 18h18" />
    <path d="M5 18V8M10 18v-5M14 18V5M19 18v-8" />
  </Icon>
);
export const LabIcon = () => (
  <Icon>
    <path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.8 3h10.4a2 2 0 0 0 1.8-3l-5-9V3" />
    <path d="M7.5 15h9" />
  </Icon>
);
/** A compass: the story's theme, timeline and clock. */
export const StoryIcon = () => (
  <Icon>
    <circle cx="12" cy="12" r="9" />
    <path d="m15.5 8.5-2 5-5 2 2-5z" />
  </Icon>
);
/** Two speech bubbles: comments from reviewers. */
export const ReviewIcon = () => (
  <Icon>
    <path d="M4 5h11v8H9l-4 3v-3H4z" />
    <path d="M18 9h2v8h-1v3l-4-3h-4v-2" />
  </Icon>
);
export const InstallIcon = () => (
  <Icon>
    <path d="M12 4v10M8 10l4 4 4-4" />
    <path d="M5 17v2h14v-2" />
  </Icon>
);
