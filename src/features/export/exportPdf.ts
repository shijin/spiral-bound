import type { ProjectContents } from "../../core/format/write";
import { err, ok, type Result } from "../../core/result";
import type { PdfRequest, PdfResponse } from "../../workers/pdf.worker";

// Asks a fresh worker for the PDF and closes it afterwards, so the large PDF
// library is only loaded while exporting.
export function makePdf(contents: ProjectContents): Promise<Result<Uint8Array<ArrayBuffer>, string>> {
  const { project, screenplay } = contents;
  const request: PdfRequest = {
    elements: [...screenplay.elements],
    titlePage: screenplay.titlePage,
    spec: project.settings.pageSpec,
    sceneNumbers: project.settings.sceneNumbers,
    showMoreContinued: project.settings.showMoreContinued,
    title: screenplay.titlePage.title?.trim() || project.title,
    createdAt: project.updatedAt,
  };
  return new Promise((resolve) => {
    const worker = new Worker(new URL("../../workers/pdf.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (e: MessageEvent<PdfResponse>) => {
      worker.terminate();
      resolve(e.data.ok ? ok(e.data.bytes) : err(e.data.message));
    };
    worker.onerror = (e) => {
      worker.terminate();
      resolve(err(e.message || "The PDF could not be made."));
    };
    worker.postMessage(request);
  });
}
