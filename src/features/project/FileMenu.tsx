import { useEffect, useRef } from "react";
import type { FileState } from "./useProject";
import { fileCommandFor, type FileCommand } from "./fileShortcuts";

type Props = {
  file: FileState;
  onCommand: (command: FileCommand) => void;
};

const buttonClass =
  "rounded-md border border-border-strong bg-bg px-3 py-1.5 text-label hover:bg-accent-subtle disabled:cursor-not-allowed disabled:opacity-50";

function time(iso: string): string {
  return new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

// Open, Save and Save As, with Ctrl+O, Ctrl+S and Ctrl+Shift+S anywhere in the app.
export function FileMenu({ file, onCommand }: Props) {
  const onCommandRef = useRef(onCommand);
  useEffect(() => {
    onCommandRef.current = onCommand;
  }, [onCommand]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const command = fileCommandFor(event);
      if (!command) return;
      // Stops the browser's own "save this web page" and "open file".
      event.preventDefault();
      if (!event.repeat) onCommandRef.current(command);
    };
    window.addEventListener("keydown", onKey, { capture: true });
    return () => window.removeEventListener("keydown", onKey, { capture: true });
  }, []);

  const status = !file.name
    ? "Not saved to a file yet"
    : file.changed
      ? `${file.name}: changes not saved to the file yet`
      : `Saved to ${file.name}${file.savedAt ? ` at ${time(file.savedAt)}` : ""}`;

  return (
    <div className="flex items-center gap-2">
      <button type="button" className={buttonClass} disabled={file.busy} onClick={() => onCommand("open")} title="Open (Ctrl+O)">
        Open
      </button>
      <button type="button" className={buttonClass} disabled={file.busy} onClick={() => onCommand("save")} title="Save (Ctrl+S)">
        Save
      </button>
      <button
        type="button"
        className={buttonClass}
        disabled={file.busy}
        onClick={() => onCommand("save-as")}
        title="Save As (Ctrl+Shift+S)"
      >
        Save As
      </button>
      <span data-testid="file-status" aria-live="polite" className="text-caption text-text-secondary">
        {status}
      </span>
    </div>
  );
}

export function FileNotice({ message, onDismiss }: { message: string; onDismiss: () => void }) {
  return (
    <div role="alert" className="flex items-center justify-center gap-3 bg-accent-subtle px-4 py-2 text-label">
      <span>{message}</span>
      <button type="button" onClick={onDismiss} className="rounded-md px-2 py-0.5 underline">
        OK
      </button>
    </div>
  );
}
