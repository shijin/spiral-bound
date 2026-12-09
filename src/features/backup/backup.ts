import { strFromU8, unzipSync, zipSync, type Zippable } from "fflate";
import { FILE_EXTENSION, FILE_MIME_TYPE, PRODUCT_NAME } from "../../config/product";
import { err, ok, type Result } from "../../core/result";
import type { FolderCopy } from "../../platform/storage/db";

// Backups, kept apart from React and the browser so they can be tested.
// A backup is never a new file format: it is the same story files that Save
// writes, either loose in a folder or bundled in one zip, so any single story
// can still be opened on its own with Open a file.

/** Days without a backup before the gentle reminder shows. */
export const REMINDER_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

export type StoryFile = { readonly name: string; readonly bytes: Uint8Array };

/** "Spiral Bound backup 2026-12-09.zip", dated in the writer's own time zone. */
export function backupZipName(now: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${PRODUCT_NAME} backup ${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.zip`;
}

/** A story's file name in a backup, never the same as another story's there. Case is ignored, as on Windows. */
export function uniqueStoryFileName(baseName: string, taken: ReadonlySet<string>): string {
  const lower = new Set([...taken].map((n) => n.toLocaleLowerCase()));
  const base = baseName.trim() || "Untitled";
  for (let n = 1; ; n += 1) {
    const name = n === 1 ? `${base}${FILE_EXTENSION}` : `${base} (${n})${FILE_EXTENSION}`;
    if (!lower.has(name.toLocaleLowerCase())) return name;
  }
}

/** "Ferry (2).spiral" -> "ferry", to tell whether a copy's name still fits its story. */
function plainName(fileName: string): string {
  return fileName
    .slice(0, fileName.length - FILE_EXTENSION.length)
    .replace(/ \(\d+\)$/, "")
    .toLocaleLowerCase();
}

/**
 * The name a story's copy in the backup folder should have now. It keeps its
 * name unless the story was renamed, and never takes another story's name.
 */
export function folderNameFor(
  projectId: string,
  baseName: string,
  copies: Readonly<Record<string, FolderCopy>>,
): string {
  const base = baseName.trim() || "Untitled";
  const mine = copies[projectId]?.fileName;
  if (mine && plainName(mine) === base.toLocaleLowerCase()) return mine;
  const others = new Set(Object.entries(copies).filter(([id]) => id !== projectId).map(([, c]) => c.fileName));
  return uniqueStoryFileName(base, others);
}

const README = (count: number) =>
  `This is a ${PRODUCT_NAME} backup of ${count} ${count === 1 ? "story" : "stories"}.\n\n` +
  `To bring them all back, open ${PRODUCT_NAME}, go to My Stories and press "Restore from a backup", then choose this zip file.\n\n` +
  `Each ${FILE_EXTENSION} file inside is one story. You can also unzip this file and open any one story with "Open a file".\n`;

export function makeBackupZip(files: readonly StoryFile[], now: Date): Uint8Array {
  const zippable: Zippable = { "Read me.txt": new TextEncoder().encode(README(files.length)) };
  // Story files are zips already, so squeezing them again only costs time.
  for (const f of files) zippable[f.name] = [f.bytes, { level: 0 }];
  return zipSync(zippable, { mtime: now });
}

/**
 * The story files in a backup zip. A single story file is accepted too, so
 * Restore works whichever the writer picks.
 */
export function readBackupFile(bytes: Uint8Array, fileName: string): Result<StoryFile[], string> {
  let entries: Record<string, Uint8Array>;
  try {
    entries = unzipSync(bytes);
  } catch {
    return err("That file is not a backup. Choose the backup .zip file, or a single story file.");
  }
  const mimetype = entries["mimetype"];
  if (mimetype && strFromU8(mimetype).trim() === FILE_MIME_TYPE) return ok([{ name: fileName, bytes }]);
  const stories = Object.entries(entries)
    .filter(([name]) => name.toLowerCase().endsWith(FILE_EXTENSION) && !name.split("/").pop()!.startsWith("."))
    .map(([name, data]) => ({ name: name.split("/").pop()!, bytes: data }));
  if (stories.length === 0) return err(`There are no ${PRODUCT_NAME} stories in that file.`);
  return ok(stories);
}

export type ReminderInput = {
  readonly lastBackupAt: string | null;
  readonly firstSeenAt: string;
  readonly snoozedUntil: string | null;
  /** The latest change to any story kept in this browser, or null when there are none. */
  readonly latestChangeAt: string | null;
};

/**
 * True when the gentle reminder should show: a story changed since the last
 * backup, which was at least seven days ago, and the writer has not put the
 * reminder off. Nothing changed means nothing new to lose, so no reminder.
 */
export function reminderDue(input: ReminderInput, now: Date): boolean {
  if (!input.latestChangeAt) return false;
  if (input.lastBackupAt && input.latestChangeAt <= input.lastBackupAt) return false;
  if (input.snoozedUntil && now.toISOString() < input.snoozedUntil) return false;
  const since = Date.parse(input.lastBackupAt ?? input.firstSeenAt);
  return now.getTime() - since >= REMINDER_DAYS * DAY_MS;
}

/** When "Remind me later" brings the reminder back. */
export function snoozeUntil(now: Date): string {
  return new Date(now.getTime() + DAY_MS).toISOString();
}

/** "today", "yesterday" or "9 days ago", for the backup line in My Stories. */
export function daysAgo(iso: string, now: Date): string {
  const days = Math.floor((now.getTime() - Date.parse(iso)) / DAY_MS);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  return `${days} days ago`;
}

export type RestoreCounts = { added: number; updated: number; kept: number; skipped: string[] };

/** One plain sentence about what Restore did. */
export function restoreMessage(counts: RestoreCounts): string {
  const story = (n: number) => `${n} ${n === 1 ? "story" : "stories"}`;
  const parts: string[] = [];
  if (counts.added > 0) parts.push(`Brought back ${story(counts.added)}.`);
  if (counts.updated > 0)
    parts.push(`Updated ${story(counts.updated)} from the backup; what was in this browser is kept in Drafts.`);
  if (counts.kept > 0)
    parts.push(`${story(counts.kept)} already here with the same or newer work, so left as ${counts.kept === 1 ? "it is" : "they are"}.`);
  if (counts.skipped.length > 0) parts.push(`Not restored: ${counts.skipped.join("; ")}.`);
  return parts.join(" ") || "Nothing to restore.";
}
