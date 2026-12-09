import { err, ok, type Result } from "../../core/result";

// Automatic backups write into a folder the writer chose once. Only Chrome
// and Edge let a web app do that. Everywhere else the writer downloads a
// backup file instead, so callers check supportsBackupFolder first.

export type FolderError =
  | { readonly kind: "cancelled" }
  | { readonly kind: "permission-needed" }
  | { readonly kind: "failed"; readonly message: string };

export function supportsBackupFolder(): boolean {
  return typeof window !== "undefined" && typeof window.showDirectoryPicker === "function";
}

function errorName(error: unknown): string {
  return error instanceof DOMException ? error.name : "";
}

function failed(error: unknown): FolderError {
  if (errorName(error) === "AbortError") return { kind: "cancelled" };
  if (errorName(error) === "NotAllowedError" || errorName(error) === "SecurityError") return { kind: "permission-needed" };
  return { kind: "failed", message: error instanceof Error ? error.message : String(error) };
}

export async function chooseBackupFolder(): Promise<Result<FileSystemDirectoryHandle, FolderError>> {
  if (!window.showDirectoryPicker) return err({ kind: "failed", message: "This browser cannot keep copies in a folder." });
  try {
    // The id makes the picker open where it was last time.
    return ok(await window.showDirectoryPicker({ id: "spiral-bound-backup", mode: "readwrite" }));
  } catch (error) {
    return err(failed(error));
  }
}

/**
 * True when the app may write to the folder now. With ask, the browser shows
 * its own prompt, which only works straight after a click.
 */
export async function folderAllowed(folder: FileSystemDirectoryHandle, ask: boolean): Promise<boolean> {
  try {
    const descriptor = { mode: "readwrite" as const };
    if ((await folder.queryPermission?.(descriptor)) === "granted") return true;
    if (!ask || !folder.requestPermission) return false;
    return (await folder.requestPermission(descriptor)) === "granted";
  } catch {
    return false;
  }
}

export async function writeIntoFolder(
  folder: FileSystemDirectoryHandle,
  name: string,
  bytes: Uint8Array,
): Promise<Result<void, FolderError>> {
  try {
    const file = await folder.getFileHandle(name, { create: true });
    // Written to a temporary file first and swapped in on close, so a crash
    // in the middle leaves the previous copy whole.
    const writable = await file.createWritable();
    await writable.write(new Uint8Array(bytes));
    await writable.close();
    return ok(undefined);
  } catch (error) {
    return err(failed(error));
  }
}

/** Removes an old copy after a story was renamed. A failure only leaves an extra file behind. */
export async function removeFromFolder(folder: FileSystemDirectoryHandle, name: string): Promise<void> {
  try {
    await folder.removeEntry(name);
  } catch {
    // Already gone, or the writer moved it. Either way nothing is lost.
  }
}
