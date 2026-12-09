import { APP_VERSION } from "../../config/product";
import { writeProjectFile, type ProjectContents } from "../../core/format/write";
import { screenplayHash } from "../../core/revisions/revisions";
import type { Result } from "../../core/result";
import type { FolderError } from "../../platform/files/backupFolder";
import type { BackupState, FolderCopy, SpiralDatabase, WorkingCopy } from "../../platform/storage/db";
import { attempt, loadWorkingCopy, saveWorkingCopy, touchRecentProject, type StorageError } from "../../platform/storage/workingCopy";
import { keepBrowserWorkAsDraft, readOpenedBytes, suggestedFileName, THIS_APP } from "../project/fileActions";
import { folderNameFor, uniqueStoryFileName, type RestoreCounts, type StoryFile } from "./backup";

// Reads and writes backups against the browser's storage. No React here, so
// it can be tested with a fake database.

export async function loadBackupState(db: SpiralDatabase, now: string): Promise<Result<BackupState, StorageError>> {
  return attempt(async () => {
    const found = await db.backup.get("main");
    if (found) return found;
    const fresh: BackupState = {
      id: "main",
      folder: null,
      folderName: null,
      copies: {},
      lastBackupAt: null,
      firstSeenAt: now,
      snoozedUntil: null,
    };
    await db.backup.put(fresh);
    return fresh;
  });
}

export function saveBackupState(db: SpiralDatabase, state: BackupState): Promise<Result<void, StorageError>> {
  return attempt(async () => {
    await db.backup.put(state);
  });
}

/** Every story kept in this browser, not only the recent ones My Stories lists. */
export function allStories(db: SpiralDatabase): Promise<Result<WorkingCopy[], StorageError>> {
  return attempt(() => db.workingCopies.toArray());
}

/** A story as the same file Save would write. */
export function storyBytes(copy: WorkingCopy): Promise<Uint8Array> {
  return writeProjectFile(copy.contents, { savedAt: copy.updatedAt, appVersion: APP_VERSION, createdBy: THIS_APP });
}

/** Every story as a file, with names that do not clash. */
export async function storyFiles(stories: readonly WorkingCopy[]): Promise<StoryFile[]> {
  const taken = new Set<string>();
  const files: StoryFile[] = [];
  for (const copy of stories) {
    const name = uniqueStoryFileName(suggestedFileName(copy.contents), taken);
    taken.add(name);
    files.push({ name, bytes: await storyBytes(copy) });
  }
  return files;
}

export type FolderWriter = {
  write: (name: string, bytes: Uint8Array) => Promise<Result<void, FolderError>>;
  remove: (name: string) => Promise<void>;
};

export type FolderPass = {
  copies: Record<string, FolderCopy>;
  /** How many stories were written this time. */
  written: number;
  /** Set when a write failed. The copies already made still count. */
  error: FolderError | null;
};

/**
 * Writes each story that changed since its last copy into the backup folder.
 * Stories removed from the browser keep their old copy: a backup folder is
 * the last place anything should disappear from.
 */
export async function copyChangedStories(
  stories: readonly WorkingCopy[],
  copies: Readonly<Record<string, FolderCopy>>,
  folder: FolderWriter,
): Promise<FolderPass> {
  const next: Record<string, FolderCopy> = { ...copies };
  let written = 0;
  for (const copy of stories) {
    const fileName = folderNameFor(copy.projectId, suggestedFileName(copy.contents), next);
    const before = next[copy.projectId];
    if (before && before.fileName === fileName && before.updatedAt === copy.updatedAt) continue;
    const result = await folder.write(fileName, await storyBytes(copy));
    if (!result.ok) return { copies: next, written, error: result.error };
    // After a rename the new copy is safe, so the old name can go.
    if (before && before.fileName !== fileName) await folder.remove(before.fileName);
    next[copy.projectId] = { fileName, updatedAt: copy.updatedAt };
    written += 1;
  }
  return { copies: next, written, error: null };
}

function titleOf(contents: ProjectContents): string {
  return contents.screenplay.titlePage.title?.trim() || contents.project.title || "Untitled";
}

/**
 * Brings stories back from backup files. A story missing from this browser
 * comes back as it was. One already here is left alone if this browser's work
 * is the same or newer. If the backup is newer, it is used and this browser's
 * version is kept as a draft, so nothing is lost either way. The open story is
 * never changed under the writer.
 */
export async function restoreStories(
  db: SpiralDatabase,
  files: readonly StoryFile[],
  openProjectId: string | null,
  now: string,
): Promise<RestoreCounts> {
  const counts: RestoreCounts = { added: 0, updated: 0, kept: 0, skipped: [] };
  for (const file of files) {
    const opened = await readOpenedBytes(file.bytes);
    if (!opened.ok) {
      counts.skipped.push(`${file.name} (damaged or not a story)`);
      continue;
    }
    const contents = opened.value.contents;
    const id = contents.project.id;
    const loaded = await loadWorkingCopy(db, id);
    if (!loaded.ok) {
      counts.skipped.push(`${file.name} (${loaded.error.message})`);
      continue;
    }
    const existing = loaded.value;
    let restored: ProjectContents;
    if (!existing) {
      restored = contents;
    } else {
      const same = (await screenplayHash(existing.contents.screenplay)) === (await screenplayHash(contents.screenplay));
      if (same || existing.updatedAt >= opened.value.savedAt) {
        counts.kept += 1;
        continue;
      }
      if (id === openProjectId) {
        counts.skipped.push(`${titleOf(contents)} (it is open now; open another story first, then restore again)`);
        continue;
      }
      restored = await keepBrowserWorkAsDraft(contents, existing.contents.screenplay, now);
    }
    const stored = await saveWorkingCopy(db, restored, now);
    if (!stored.ok) {
      counts.skipped.push(`${file.name} (${stored.error.message})`);
      continue;
    }
    await touchRecentProject(db, { projectId: id, title: titleOf(restored) }, now);
    if (existing) counts.updated += 1;
    else counts.added += 1;
  }
  return counts;
}
