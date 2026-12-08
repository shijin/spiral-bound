import { useCallback, useState } from "react";
import type { ProjectContents } from "../../core/format/write";
import { saveExportedFile } from "../../platform/files/files";
import { fileErrorMessage, suggestedFileName } from "../project/fileActions";
import { writeFdx } from "./fdxWrite";
import { writeFountain } from "./fountainWrite";

export type ScriptFormat = "fdx" | "fountain";

const TYPES: Record<ScriptFormat, { description: string; mime: string; extension: string }> = {
  fdx: { description: "Final Draft script", mime: "application/xml", extension: ".fdx" },
  fountain: { description: "Fountain script", mime: "text/plain", extension: ".fountain" },
};

/** The script as a Final Draft or Fountain file, ready to save. */
export function scriptFileText(contents: ProjectContents, format: ScriptFormat): string {
  const { settings } = contents.project;
  return format === "fdx"
    ? writeFdx(contents.screenplay, { pageSpec: settings.pageSpec, sceneNumbers: settings.sceneNumbers })
    : writeFountain(contents.screenplay, settings.sceneNumbers);
}

// Saves the script for other apps: Final Draft (.fdx) for Final Draft,
// WriterSolo, WriterDuet and Fade In, or Fountain for Highland, Beat and
// any text editor. The project file itself is not changed.
export function useScriptExport(snapshot: () => ProjectContents | null) {
  const [error, setError] = useState<string | null>(null);

  const exportScript = useCallback(
    async (format: ScriptFormat) => {
      const contents = snapshot();
      if (!contents) return;
      setError(null);
      const type = TYPES[format];
      const bytes = new TextEncoder().encode(scriptFileText(contents, format));
      const saved = await saveExportedFile(bytes, `${suggestedFileName(contents)}${type.extension}`, type);
      if (!saved.ok) setError(fileErrorMessage(saved.error));
    },
    [snapshot],
  );

  const dismissError = useCallback(() => setError(null), []);
  return { error, exportScript, dismissError };
}
