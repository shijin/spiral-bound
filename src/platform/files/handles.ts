import type { Result } from "../../core/result";
import type { SpiralDatabase } from "../storage/db";
import { attempt, type StorageError } from "../storage/workingCopy";
import type { FileTarget } from "./files";

// Chrome and Edge allow a file handle to be stored in IndexedDB, so in a later
// session the app can save to the same file after one permission prompt,
// instead of asking the writer to find the file again.
export function rememberFileHandle(
  db: SpiralDatabase,
  projectId: string,
  handle: FileSystemFileHandle,
): Promise<Result<void, StorageError>> {
  return attempt(async () => {
    await db.fileHandles.put({ projectId, handle, name: handle.name });
  });
}

export function recallFileTarget(db: SpiralDatabase, projectId: string): Promise<Result<FileTarget | null, StorageError>> {
  return attempt(async () => {
    const stored = await db.fileHandles.get(projectId);
    return stored ? { kind: "handle" as const, handle: stored.handle, name: stored.name } : null;
  });
}

export function forgetFileHandle(db: SpiralDatabase, projectId: string): Promise<Result<void, StorageError>> {
  return attempt(() => db.fileHandles.delete(projectId));
}