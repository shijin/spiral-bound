import type { ProjectContents } from "../../core/format/write";
import { err, ok, type Result } from "../../core/result";
import type { JournalEntry, RecentProject, SpiralDatabase, WorkingCopy } from "./db";

export type StorageError = { readonly kind: "storage-failed"; readonly message: string };

// Enough to step back through roughly the last minute of typing pauses.
export const JOURNAL_LIMIT = 20;

// Browser storage can fail (full disk, private browsing, a cleared site), and
// that must reach the UI as a value it handles, never as an unhandled crash.
export async function attempt<T>(action: () => Promise<T>): Promise<Result<T, StorageError>> {
  try {
    return ok(await action());
  } catch (error) {
    return err({ kind: "storage-failed", message: error instanceof Error ? error.message : String(error) });
  }
}

export function saveWorkingCopy(
  db: SpiralDatabase,
  contents: ProjectContents,
  now: string,
): Promise<Result<void, StorageError>> {
  const projectId = contents.project.id;
  // One transaction: the working copy and its journal entry are saved together or not at all.
  return attempt(() =>
    db.transaction("rw", db.workingCopies, db.journal, async () => {
      const existing = await db.workingCopies.get(projectId);
      await db.workingCopies.put({ projectId, contents, updatedAt: now, savedToFileAt: existing?.savedToFileAt ?? null });
      await db.journal.add({ projectId, savedAt: now, screenplay: contents.screenplay });
      const keys = await db.journal.where("projectId").equals(projectId).primaryKeys();
      const excess = keys.length - JOURNAL_LIMIT;
      if (excess > 0) await db.journal.bulkDelete(keys.slice(0, excess));
    }),
  );
}

export function markSavedToFile(db: SpiralDatabase, projectId: string, at: string): Promise<Result<void, StorageError>> {
  return attempt(async () => {
    await db.workingCopies.update(projectId, { savedToFileAt: at });
  });
}

export function loadWorkingCopy(db: SpiralDatabase, projectId: string): Promise<Result<WorkingCopy | null, StorageError>> {
  return attempt(async () => (await db.workingCopies.get(projectId)) ?? null);
}

// ISO 8601 UTC strings sort in time order, so plain comparison is safe here.
export function hasUnsavedChanges(copy: WorkingCopy): boolean {
  return copy.savedToFileAt === null || copy.updatedAt > copy.savedToFileAt;
}

export function listJournal(db: SpiralDatabase, projectId: string): Promise<Result<JournalEntry[], StorageError>> {
  return attempt(() => db.journal.where("projectId").equals(projectId).sortBy("seq"));
}

export function touchRecentProject(
  db: SpiralDatabase,
  project: { projectId: string; title: string },
  now: string,
): Promise<Result<void, StorageError>> {
  return attempt(async () => {
    await db.recentProjects.put({ ...project, openedAt: now });
  });
}

export function listRecentProjects(db: SpiralDatabase, limit = 20): Promise<Result<RecentProject[], StorageError>> {
  return attempt(() => db.recentProjects.orderBy("openedAt").reverse().limit(limit).toArray());
}
/** Changes the title shown in My Stories without moving the script up the list. */
export function renameRecentProject(db: SpiralDatabase, projectId: string, title: string): Promise<Result<void, StorageError>> {
  return attempt(async () => {
    await db.recentProjects.update(projectId, { title });
  });
}

/**
 * Forgets a script in this browser: its working copy, typing journal, place
 * in My Stories and remembered file. A file saved on the computer is not touched.
 */
export function removeStoredProject(db: SpiralDatabase, projectId: string): Promise<Result<void, StorageError>> {
  return attempt(() =>
    db.transaction("rw", [db.workingCopies, db.journal, db.recentProjects, db.fileHandles], async () => {
      await db.workingCopies.delete(projectId);
      await db.journal.where("projectId").equals(projectId).delete();
      await db.recentProjects.delete(projectId);
      await db.fileHandles.delete(projectId);
    }),
  );
}
