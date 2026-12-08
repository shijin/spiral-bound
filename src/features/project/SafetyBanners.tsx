import type { NewerWorkChoice, NewerWorkQuestion } from "./useProject";

function when(iso: string): string {
  return new Date(iso).toLocaleString([], { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

const buttonClass = "rounded-md border border-border-strong bg-bg px-3 py-1 text-label hover:bg-accent-subtle";
const primaryClass = "rounded-md bg-accent px-3 py-1 text-label text-bg";

// Shown when another tab already has this script open. Two tabs saving the
// same script would overwrite each other, so this one only shows it.
export function LockedBanner({ onRetry }: { onRetry: () => void }) {
  return (
    <div role="alert" className="flex items-center justify-center gap-3 bg-accent-subtle px-4 py-2 text-label">
      <span>This script is open in another tab, so it is read only here. Close the other tab to write in this one.</span>
      <button type="button" className={buttonClass} onClick={onRetry}>
        Try again
      </button>
    </div>
  );
}

// Shown when the file just opened is older than the work this browser holds
// on the same script. Either way nothing is lost.
export function NewerWorkPrompt({
  question,
  onChoose,
}: {
  question: NewerWorkQuestion;
  onChoose: (choice: NewerWorkChoice) => void;
}) {
  return (
    <div
      role="alertdialog"
      aria-label="Newer work in this browser"
      className="flex flex-wrap items-center justify-center gap-3 bg-accent-subtle px-4 py-2 text-label"
    >
      <span>
        This browser has newer work on “{question.title}” (changed {when(question.browserChangedAt)}) than the file you
        opened (saved {when(question.fileSavedAt)}).
      </span>
      <button type="button" className={primaryClass} onClick={() => onChoose("browser")}>
        Keep the newer work
      </button>
      <button type="button" className={buttonClass} onClick={() => onChoose("file")}>
        Use the file (newer work goes to Drafts)
      </button>
    </div>
  );
}
