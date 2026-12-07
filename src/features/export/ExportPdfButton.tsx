const buttonClass =
  "rounded-md border border-border-strong bg-bg px-3 py-1.5 text-label hover:bg-accent-subtle disabled:cursor-not-allowed disabled:opacity-50";

export function ExportPdfButton({ busy, onExport }: { busy: boolean; onExport: () => void }) {
  return (
    <button type="button" className={buttonClass} disabled={busy} onClick={onExport} title="Export a PDF of the script">
      {busy ? "Making PDF…" : "Export PDF"}
    </button>
  );
}
