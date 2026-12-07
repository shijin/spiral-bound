import type { SaveState } from "./useProject";

function time(iso: string): string {
  return new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

// A quiet line that says the work is safe, and speaks up only if it is not.
export function SaveStatus({ save }: { save: SaveState }) {
  if (save.kind === "failed") {
    return (
      <span role="alert" className="text-caption text-error">
        Could not save on this computer: {save.message}
      </span>
    );
  }
  const text =
    save.kind === "saving" ? "Saving…" : save.kind === "saved" ? `Saved on this computer at ${time(save.at)}` : "";
  return (
    <span aria-live="polite" className="text-caption text-text-secondary">
      {text}
    </span>
  );
}

export function RestoredBanner({ from, onDismiss }: { from: string; onDismiss: () => void }) {
  return (
    <div role="status" className="flex items-center justify-center gap-3 bg-accent-subtle px-4 py-2 text-label">
      <span>
        Restored your latest work from {time(from)}. It has changes that are not in a saved file yet.
      </span>
      <button type="button" onClick={onDismiss} className="rounded-md px-2 py-0.5 underline">
        OK
      </button>
    </div>
  );
}
