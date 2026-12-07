import { useCallback, useRef, useState } from "react";
import type { ProjectContents } from "../../core/format/write";
import { downloadFile } from "../../platform/files/files";
import { suggestedFileName } from "../project/fileActions";
import { makePdf } from "./exportPdf";

// Export PDF: makes the PDF of the script as it is right now and downloads it.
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
      if (result.ok) downloadFile(result.value, `${suggestedFileName(contents)}.pdf`, "application/pdf");
      else setError(`The PDF could not be made: ${result.error}`);
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, [snapshot]);

  const dismissError = useCallback(() => setError(null), []);

  return { busy, error, exportPdf, dismissError };
}
