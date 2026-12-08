import { useState } from "react";
import { ChevronDownIcon, ExportIcon } from "../../ui/icons";
import type { ScriptFormat } from "./useScriptExport";

const mainClass =
  "flex items-center gap-1.5 rounded-l-lg bg-accent px-3 py-1.5 text-label text-bg hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50";
const caretClass =
  "flex items-center rounded-r-lg border-l border-bg/30 bg-accent px-1.5 py-1.5 text-bg hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50";
const itemClass = "block w-full rounded-md px-3 py-2 text-left text-label hover:bg-accent-subtle";

type Props = {
  busy: boolean;
  onExport: () => void;
  onExportScript: (format: ScriptFormat) => void;
};

// Export PDF, the usual choice, with the other formats one click away.
export function ExportPdfButton({ busy, onExport, onExportScript }: Props) {
  const [open, setOpen] = useState(false);
  const choose = (format: ScriptFormat) => {
    setOpen(false);
    onExportScript(format);
  };

  return (
    <div
      className="relative flex"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") setOpen(false);
      }}
    >
      <button type="button" className={mainClass} disabled={busy} onClick={onExport} title="Export a PDF of the script">
        <ExportIcon />
        {busy ? "Making PDF…" : "Export PDF"}
      </button>
      <button
        type="button"
        className={caretClass}
        aria-label="More export formats"
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={busy}
        onClick={() => setOpen((o) => !o)}
      >
        <ChevronDownIcon />
      </button>
      {open ? (
        <div
          role="menu"
          aria-label="Export formats"
          className="absolute top-full right-0 z-20 mt-1 w-64 rounded-lg border border-border-strong bg-bg p-1 shadow-lg"
        >
          <button type="button" role="menuitem" className={itemClass} onClick={() => choose("fdx")}>
            Final Draft (.fdx)
            <span className="block text-caption text-text-secondary">For Final Draft, WriterSolo, WriterDuet, Fade In</span>
          </button>
          <button type="button" role="menuitem" className={itemClass} onClick={() => choose("fountain")}>
            Fountain (.fountain)
            <span className="block text-caption text-text-secondary">Plain text, for Highland, Beat and others</span>
          </button>
        </div>
      ) : null}
    </div>
  );
}
