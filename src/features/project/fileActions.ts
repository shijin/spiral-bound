import { APP_VERSION, PRODUCT_NAME } from "../../config/product";
import { readProjectFile, type ReadFailure } from "../../core/format/read";
import { writeProjectFile, type AppInfo, type ProjectContents } from "../../core/format/write";
import { err, ok, type Result } from "../../core/result";
import type { FileTarget, OpenError, SaveError } from "../../platform/files/files";
import { rememberFileHandle } from "../../platform/files/handles";
import type { Screenplay } from "../../core/model/screenplay";
import { addCheckpoint, screenplayHash } from "../../core/revisions/revisions";
import type { SpiralDatabase, WorkingCopy } from "../../platform/storage/db";
import { markSavedToFile, saveWorkingCopy, type StorageError } from "../../platform/storage/workingCopy";

// Save and Open, kept apart from React so they can be tested without a browser.

export const THIS_APP: AppInfo = { app: PRODUCT_NAME, appVersion: APP_VERSION };

export type WriteBytes = (target: FileTarget, bytes: Uint8Array) => Promise<Result<void, SaveError>>;

/** The name offered in the save dialog: the script's title, made safe for any computer. */
export function suggestedFileName(contents: ProjectContents): string {
  const title = contents.screenplay.titlePage.title?.trim() || contents.project.title.trim() || "Untitled";
  // Windows refuses these characters in file names.
  return title.replace(/[\\/:*?"<>|]+/g, "-").replace(/\s+/g, " ").slice(0, 120);
}

/** Writes the project to the file, then records in the browser that it was saved. */
export async function saveContentsToFile(
  db: SpiralDatabase,
  write: WriteBytes,
  contents: ProjectContents,
  target: FileTarget,
  createdBy: AppInfo,
  now: string,
): Promise<Result<ProjectContents, SaveError | StorageError>> {
  const title = contents.screenplay.titlePage.title?.trim() || contents.project.title;
  const saved: ProjectContents = { ...contents, project: { ...contents.project, title, updatedAt: now } };
  const bytes = await writeProjectFile(saved, { savedAt: now, appVersion: APP_VERSION, createdBy });
  const written = await write(target, bytes);
  if (!written.ok) return written;

  // The file is safe. Now make the browser copy match it.
  const stored = await saveWorkingCopy(db, saved, now);
  if (!stored.ok) return stored;
  const marked = await markSavedToFile(db, saved.project.id, now);
  if (!marked.ok) return marked;
  // Remembering the file only saves a step next time, so a failure here is not an error.
  if (target.kind === "handle") await rememberFileHandle(db, saved.project.id, target.handle);
  return ok(saved);
}

export type OpenedProject = {
  readonly contents: ProjectContents;
  readonly createdBy: AppInfo;
  readonly problems: readonly string[];
  /** When the file was saved. */
  readonly savedAt: string;
};

export async function readOpenedBytes(bytes: Uint8Array): Promise<Result<OpenedProject, ReadFailure>> {
  const read = await readProjectFile(bytes);
  if (!read.ok) return err(read.error);
  const { contents, manifest, problems } = read.value;
  return ok({ contents, createdBy: manifest.createdBy, problems, savedAt: manifest.savedAt });
}

/** Records an opened file in the browser, as if it had just been saved there. */
export async function storeOpenedProject(
  db: SpiralDatabase,
  opened: OpenedProject,
  target: FileTarget,
  now: string,
): Promise<Result<void, StorageError>> {
  const stored = await saveWorkingCopy(db, opened.contents, now);
  if (!stored.ok) return stored;
  const marked = await markSavedToFile(db, opened.contents.project.id, now);
  if (!marked.ok) return marked;
  if (target.kind === "handle") await rememberFileHandle(db, opened.contents.project.id, target.handle);
  return ok(undefined);
}

/**
 * True when this browser holds work on the same script that was changed
 * after the opened file was saved and differs from it. Opening the file
 * would then replace newer work, so the writer is asked first.
 */
export async function browserHasNewerWork(copy: WorkingCopy | null, opened: OpenedProject): Promise<boolean> {
  if (!copy || copy.projectId !== opened.contents.project.id) return false;
  if (copy.updatedAt <= opened.savedAt) return false;
  const [mine, theirs] = await Promise.all([
    screenplayHash(copy.contents.screenplay),
    screenplayHash(opened.contents.screenplay),
  ]);
  return mine !== theirs;
}

export const BROWSER_COPY_DRAFT = "From this browser, before opening the file";

/** The opened file, with the browser's newer work kept as a draft so nothing is lost. */
export async function keepBrowserWorkAsDraft(
  opened: ProjectContents,
  browserScreenplay: Screenplay,
  now: string,
): Promise<ProjectContents> {
  const withDraft = await addCheckpoint(
    { ...opened, screenplay: browserScreenplay },
    { kind: "recovered", now, name: BROWSER_COPY_DRAFT },
  );
  return { ...withDraft, screenplay: opened.screenplay };
}

/** Plain sentences for the writer. Null means say nothing (they cancelled). */
export function fileErrorMessage(error: SaveError | OpenError | ReadFailure | StorageError): string | null {
  switch (error.kind) {
    case "cancelled":
      return null;
    case "permission-denied":
      return "The browser was not allowed to write to that file. Try Save As and choose a place again.";
    case "write-failed":
      return `The file could not be saved: ${error.message}`;
    case "read-failed":
      return `The file could not be read: ${error.message}`;
    case "not-a-project":
      return `That file is not a ${PRODUCT_NAME} script.`;
    case "newer-version":
      return `That file was saved by a newer version of ${PRODUCT_NAME}. Reload the app to update it, then try again.`;
    case "corrupt":
      return `That file is damaged and could not be opened. ${error.reason}`;
    case "storage-failed":
      return `The file is fine, but this browser could not keep a copy: ${error.message}`;
  }
}
