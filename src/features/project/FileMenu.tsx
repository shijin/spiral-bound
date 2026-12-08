import { useEffect, useRef } from "react";
import type { FileState } from "./useProject";
import { fileCommandFor, type FileCommand } from "./fileShortcuts";
import { OpenIcon, SaveAsIcon, SaveIcon } from "../../ui/icons";
import { Tip } from "../../ui/Tip";

type Props = {
  file: FileState;
  onCommand: (command: FileCommand) => void;
};

const buttonClass =
  "group/tip relative grid size-8 place-items-center rounded-lg border border-border-subtle bg-bg-elevated text-text-secondary transition-colors duration-150 hover:border-border-strong hover:text-text-primary disabled:cursor-not-allowed disabled:opacity-50";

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

  return (
    <div className="flex items-center gap-1.5">
      <button type="button" aria-label="Open" className={buttonClass} disabled={file.busy} onClick={() => onCommand("open")}>
        <OpenIcon />
        <Tip label="Open a file" keys="Ctrl+O" align="end" />
      </button>
      <button type="button" aria-label="Save" className={buttonClass} disabled={file.busy} onClick={() => onCommand("save")}>
        <SaveIcon />
        <Tip label="Save" keys="Ctrl+S" align="end" />
      </button>
      <button
        type="button"
        aria-label="Save As"
        className={buttonClass}
        disabled={file.busy}
        onClick={() => onCommand("save-as")}
      >
        <SaveAsIcon />
        <Tip label="Save as a new file" keys="Ctrl+Shift+S" align="end" />
      </button>
    </div>
  );
}

/** Whether the file on disk is up to date, for the status bar. */
export function FileStatus({ file }: { file: FileState }) {
  const status = !file.name
    ? "Not saved to a file yet"
    : file.changed
      ? `${file.name}: changes not saved to the file yet`
      : `Saved to ${file.name}${file.savedAt ? ` at ${time(file.savedAt)}` : ""}`;
  const dot = !file.name || file.changed ? "bg-warning" : "bg-success";
  return (
    <span className="flex items-center gap-1.5">
      <span aria-hidden="true" className={`size-1.5 rounded-full ${dot}`} />
      <span data-testid="file-status" aria-live="polite">
        {status}
      </span>
    </span>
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
