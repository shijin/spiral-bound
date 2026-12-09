import { zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import {
  backupZipName,
  daysAgo,
  folderNameFor,
  makeBackupZip,
  readBackupFile,
  reminderDue,
  restoreMessage,
  snoozeUntil,
  uniqueStoryFileName,
} from "./backup";

const day = (n: number, hour = 9) => new Date(Date.UTC(2026, 11, n, hour));
const iso = (n: number, hour = 9) => day(n, hour).toISOString();

describe("backup file names", () => {
  it("dates the backup zip", () => {
    expect(backupZipName(new Date(2026, 11, 9, 14, 0))).toBe("Spiral Bound backup 2026-12-09.zip");
  });

  it("never gives two stories the same name, ignoring case", () => {
    expect(uniqueStoryFileName("Ferry", new Set())).toBe("Ferry.spiral");
    expect(uniqueStoryFileName("Ferry", new Set(["ferry.spiral", "Ferry (2).spiral"]))).toBe("Ferry (3).spiral");
    expect(uniqueStoryFileName("  ", new Set())).toBe("Untitled.spiral");
  });

  it("keeps a story's folder copy name until the story is renamed", () => {
    const copies = {
      a: { fileName: "Ferry.spiral", updatedAt: iso(1) },
      b: { fileName: "Ferry (2).spiral", updatedAt: iso(1) },
    };
    expect(folderNameFor("a", "Ferry", copies)).toBe("Ferry.spiral");
    // A numbered name is kept, not swapped for another number.
    expect(folderNameFor("b", "Ferry", copies)).toBe("Ferry (2).spiral");
    expect(folderNameFor("b", "Night Crossing", copies)).toBe("Night Crossing.spiral");
    expect(folderNameFor("c", "Ferry", copies)).toBe("Ferry (3).spiral");
  });
});

describe("backup zip", () => {
  it("holds each story file as it is, and reads them back", () => {
    const one = new Uint8Array([1, 2, 3]);
    const two = new Uint8Array([4, 5]);
    const zip = makeBackupZip(
      [
        { name: "Ferry.spiral", bytes: one },
        { name: "Night.spiral", bytes: two },
      ],
      day(9),
    );
    const read = readBackupFile(zip, "backup.zip");
    expect(read.ok).toBe(true);
    if (!read.ok) return;
    expect(read.value.map((f) => f.name)).toEqual(["Ferry.spiral", "Night.spiral"]);
    expect([...read.value[0]!.bytes]).toEqual([1, 2, 3]);
  });

  it("accepts a single story file, and a zip with stories in a folder", () => {
    const story = zipSync({ mimetype: new TextEncoder().encode("application/vnd.spiralbound.project+zip") });
    const single = readBackupFile(story, "Ferry.spiral");
    expect(single.ok && single.value.map((f) => f.name)).toEqual(["Ferry.spiral"]);
    const nested = readBackupFile(zipSync({ "backup/Ferry.spiral": new Uint8Array([1]) }), "x.zip");
    expect(nested.ok && nested.value.map((f) => f.name)).toEqual(["Ferry.spiral"]);
  });

  it("says plainly when a file is not a backup", () => {
    expect(readBackupFile(new Uint8Array([1, 2, 3]), "notes.txt")).toMatchObject({ ok: false });
    const empty = readBackupFile(zipSync({ "photo.jpg": new Uint8Array([1]) }), "x.zip");
    expect(empty.ok ? "" : empty.error).toContain("no Spiral Bound stories");
  });
});

describe("backup reminder", () => {
  const base = { lastBackupAt: null, firstSeenAt: iso(1), snoozedUntil: null, latestChangeAt: iso(5) };

  it("shows after seven days without a backup", () => {
    expect(reminderDue(base, day(7))).toBe(false);
    expect(reminderDue(base, day(8))).toBe(true);
    expect(reminderDue({ ...base, lastBackupAt: iso(4) }, day(10))).toBe(false);
    expect(reminderDue({ ...base, lastBackupAt: iso(4) }, day(11))).toBe(true);
  });

  it("stays away when nothing changed since the backup, or there are no stories", () => {
    expect(reminderDue({ ...base, lastBackupAt: iso(6) }, day(20))).toBe(false);
    expect(reminderDue({ ...base, latestChangeAt: null }, day(20))).toBe(false);
  });

  it("waits a day after Later", () => {
    const later = snoozeUntil(day(8));
    expect(reminderDue({ ...base, snoozedUntil: later }, day(8, 20))).toBe(false);
    expect(reminderDue({ ...base, snoozedUntil: later }, day(9, 10))).toBe(true);
  });

  it("says how long ago in plain words", () => {
    expect(daysAgo(iso(9, 1), day(9, 20))).toBe("today");
    expect(daysAgo(iso(8), day(9, 10))).toBe("yesterday");
    expect(daysAgo(iso(1), day(10))).toBe("9 days ago");
  });
});

describe("restore message", () => {
  it("names what happened to the stories", () => {
    expect(restoreMessage({ added: 2, updated: 1, kept: 1, skipped: ["Old.spiral (damaged or not a story)"] })).toBe(
      "Brought back 2 stories. Updated 1 story from the backup; what was in this browser is kept in Drafts. " +
        "1 story already here with the same or newer work, so left as it is. Not restored: Old.spiral (damaged or not a story).",
    );
    expect(restoreMessage({ added: 0, updated: 0, kept: 0, skipped: [] })).toBe("Nothing to restore.");
  });
});
