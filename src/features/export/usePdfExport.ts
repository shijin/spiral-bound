import { useCallback, useRef, useState } from "react";
import type { ProjectContents } from "../../core/format/write";
import { saveExportedFile } from "../../platform/files/files";
import { fileErrorMessage, suggestedFileName } from "../project/fileActions";

const PDF_TYPE = { description: "PDF document", mime: "application/pdf", extension: ".pdf" };
import { makePdf } from "./exportPdf";

// Export PDF: makes the PDF of the script as it is right now, then asks
// where to save it (Chrome and Edge) or downloads it (other browsers).
export function usePdfExport(snapshot: () => ProjectContents | null) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const running = useRef(false);

  const exportPdf = useCallback(async () => {
    const contents = snapshot();
    if (!contents || running.current) return;
    running.current = true;
    setBusy(true);
    setError(null);
    try {
      const result = await makePdf(contents);
      if (!result.ok) return setError(`The PDF could not be made: ${result.error}`);
      const saved = await saveExportedFile(result.value, `${suggestedFileName(contents)}.pdf`, PDF_TYPE);
      if (!saved.ok) setError(fileErrorMessage(saved.error));
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, [snapshot]);

  const dismissError = useCallback(() => setError(null), []);

  return { busy, error, exportPdf, dismissError };
}
