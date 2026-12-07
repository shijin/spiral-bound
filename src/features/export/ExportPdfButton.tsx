import { ExportIcon } from "../../ui/icons";

const buttonClass =
  "flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-label text-bg hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50";

export function ExportPdfButton({ busy, onExport }: { busy: boolean; onExport: () => void }) {
  return (
    <button type="button" className={buttonClass} disabled={busy} onClick={onExport} title="Export a PDF of the script">
      <ExportIcon />
      {busy ? "Making PDF…" : "Export PDF"}
    </button>
  );
}
