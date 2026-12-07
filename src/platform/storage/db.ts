import Dexie, { type EntityTable } from "dexie";
import type { ProjectContents } from "../../core/format/write";
import type { Screenplay } from "../../core/model/screenplay";

export type WorkingCopy = {
  projectId: string;
  contents: ProjectContents;
  updatedAt: string;
  /** When this state was last written to the file on disk. Null means never. */
  savedToFileAt: string | null;
};

export type JournalEntry = {
  seq: number;
  projectId: string;
  savedAt: string;
  screenplay: Screenplay;
};

export type RecentProject = {
  projectId: string;
  title: string;
  openedAt: string;
};

export type StoredFileHandle = {
  projectId: string;
  handle: FileSystemFileHandle;
  name: string;
};

export type SpiralDatabase = Dexie & {
  workingCopies: EntityTable<WorkingCopy, "projectId">;
  journal: EntityTable<JournalEntry, "seq">;
  recentProjects: EntityTable<RecentProject, "projectId">;
  fileHandles: EntityTable<StoredFileHandle, "projectId">;
};

// A fixed name, not the product name: renaming the product must never orphan
// work already stored in a student's browser.
export const DATABASE_NAME = "spiral-bound";

export function openDatabase(name: string = DATABASE_NAME): SpiralDatabase {
  const db = new Dexie(name) as SpiralDatabase;
  // Version numbers only go up. A schema change adds a new version below the
  // last one. Existing versions are never edited, because students' browsers
  // already hold data in those shapes.
  db.version(1).stores({
    workingCopies: "projectId",
    journal: "++seq, projectId",
    recentProjects: "projectId, openedAt",
  });
  db.version(2).stores({
    fileHandles: "projectId",
  });
  return db;
}