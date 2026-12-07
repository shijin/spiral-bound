import { FILE_EXTENSION, FILE_MIME_TYPE, PRODUCT_NAME } from "../../config/product";
import { err, ok, type Result } from "../../core/result";

export type FileTarget =
  | { readonly kind: "handle"; readonly handle: FileSystemFileHandle; readonly name: string }
  | { readonly kind: "download"; readonly name: string };

export type SaveError =
  | { readonly kind: "cancelled" }
  | { readonly kind: "permission-denied" }
  | { readonly kind: "write-failed"; readonly message: string };

export type OpenError =
  | { readonly kind: "cancelled" }
  | { readonly kind: "read-failed"; readonly message: string };

const pickerTypes = [{ description: `${PRODUCT_NAME} project`, accept: { [FILE_MIME_TYPE]: [FILE_EXTENSION] } }];

// Chrome and Edge can write straight to a file the writer chose. Firefox and
// Safari cannot, so they fall back to downloads and uploads. Both paths sit
// behind these same functions so the rest of the app never needs to know which.
export function supportsFileSystemAccess(): boolean {
  return typeof window !== "undefined" && typeof window.showSaveFilePicker === "function";
}

export function withExtension(name: string): string {
  return name.toLowerCase().endsWith(FILE_EXTENSION) ? name : `${name}${FILE_EXTENSION}`;
}

function errorName(error: unknown): string {
  return error instanceof DOMException ? error.name : "";
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export async function chooseSaveTarget(suggestedName: string): Promise<Result<FileTarget, SaveError>> {
  const name = withExtension(suggestedName);
  if (!window.showSaveFilePicker) return ok({ kind: "download", name });
  try {
    const handle = await window.showSaveFilePicker({ suggestedName: name, types: pickerTypes });
    return ok({ kind: "handle", handle, name: handle.name });
  } catch (error) {
    if (errorName(error) === "AbortError") return err({ kind: "cancelled" });
    return err({ kind: "write-failed", message: messageOf(error) });
  }
}

export async function writeToTarget(target: FileTarget, bytes: Uint8Array): Promise<Result<void, SaveError>> {
  const data = new Uint8Array(bytes);
  if (target.kind === "download") {
    downloadBytes(data, target.name);
    return ok(undefined);
  }
  try {
    if (target.handle.requestPermission) {
      const permission = await target.handle.requestPermission({ mode: "readwrite" });
      if (permission !== "granted") return err({ kind: "permission-denied" });
    }
    // createWritable writes to a temporary file and only replaces the real one
    // on close, so a crash in the middle of a save leaves the previous version intact.
    const writable = await target.handle.createWritable();
    await writable.write(data);
    await writable.close();
    return ok(undefined);
  } catch (error) {
    if (errorName(error) === "NotAllowedError") return err({ kind: "permission-denied" });
    return err({ kind: "write-failed", message: messageOf(error) });
  }
}

export async function openProjectFile(): Promise<Result<{ bytes: Uint8Array; target: FileTarget }, OpenError>> {
  if (window.showOpenFilePicker) {
    try {
      const [handle] = await window.showOpenFilePicker({ types: pickerTypes });
      if (!handle) return err({ kind: "cancelled" });
      const file = await handle.getFile();
      return ok({ bytes: new Uint8Array(await file.arrayBuffer()), target: { kind: "handle", handle, name: handle.name } });
    } catch (error) {
      if (errorName(error) === "AbortError") return err({ kind: "cancelled" });
      return err({ kind: "read-failed", message: messageOf(error) });
    }
  }
  const file = await pickFileWithInput();
  if (!file) return err({ kind: "cancelled" });
  try {
    return ok({ bytes: new Uint8Array(await file.arrayBuffer()), target: { kind: "download", name: file.name } });
  } catch (error) {
    return err({ kind: "read-failed", message: messageOf(error) });
  }
}

export type ExportOutcome = "saved" | "downloaded";

/**
 * Saves an exported file such as a PDF. Chrome and Edge ask where to put
 * it; other browsers download it.
 */
export async function saveExportedFile(
  bytes: Uint8Array,
  name: string,
  type: { description: string; mime: string; extension: string },
): Promise<Result<ExportOutcome, SaveError>> {
  const data = new Uint8Array(bytes);
  if (!window.showSaveFilePicker) {
    downloadFile(data, name, type.mime);
    return ok("downloaded");
  }
  try {
    const handle = await window.showSaveFilePicker({
      suggestedName: name,
      types: [{ description: type.description, accept: { [type.mime]: [type.extension] } }],
    });
    const writable = await handle.createWritable();
    await writable.write(data);
    await writable.close();
    return ok("saved");
  } catch (error) {
    if (errorName(error) === "AbortError") return err({ kind: "cancelled" });
    if (errorName(error) === "NotAllowedError") return err({ kind: "permission-denied" });
    return err({ kind: "write-failed", message: messageOf(error) });
  }
}

function downloadBytes(data: Uint8Array<ArrayBuffer>, name: string): void {
  downloadFile(data, name, FILE_MIME_TYPE);
}

/** Hands bytes to the browser as a download, for example an exported PDF. */
export function downloadFile(data: Uint8Array<ArrayBuffer>, name: string, type: string): void {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  // Revoked later rather than at once: some browsers start the download asynchronously.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

function pickFileWithInput(): Promise<File | null> {
  return new Promise((resolve) => {
    const picker = document.createElement("input");
    picker.type = "file";
    picker.accept = FILE_EXTENSION;
    picker.addEventListener("change", () => resolve(picker.files?.[0] ?? null));
    picker.addEventListener("cancel", () => resolve(null));
    picker.click();
  });
}