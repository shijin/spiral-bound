import { useState } from "react";
import { ChevronDownIcon, ExportIcon } from "../../ui/icons";
import type { ScriptFormat } from "./useScriptExport";

const mainClass =
  "flex h-8 items-center gap-1.5 rounded-l-lg bg-primary pr-3 pl-2.5 text-label font-semibold text-on-primary transition-colors duration-150 hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-50 [&_svg]:size-4";
const caretClass =
  "flex h-8 items-center rounded-r-lg border-l border-on-primary/25 bg-primary px-1.5 text-on-primary transition-colors duration-150 hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-50 [&_svg]:size-4";
const itemClass = "block w-full rounded-lg px-3 py-2 text-left text-label transition-colors hover:bg-accent-subtle";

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
      className="relative flex rounded-lg shadow-md shadow-primary/30"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") setOpen(false);
      }}
    >
      <button type="button" className={mainClass} disabled={busy} onClick={onExport}>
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
          className="absolute top-full right-0 z-20 mt-2 w-64 origin-top-right animate-pop-in rounded-xl border border-border-strong bg-bg-elevated p-1 shadow-2xl"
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
