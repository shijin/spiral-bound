import { useCallback, useEffect, useRef, useState } from "react";
import {
  chooseBackupFolder,
  folderAllowed,
  removeFromFolder,
  supportsBackupFolder,
  writeIntoFolder,
} from "../../platform/files/backupFolder";
import { downloadFile } from "../../platform/files/files";
import { openDatabase, type BackupState } from "../../platform/storage/db";
import { backupZipName, makeBackupZip, readBackupFile, reminderDue, restoreMessage, snoozeUntil } from "./backup";
import { allStories, copyChangedStories, loadBackupState, restoreStories, saveBackupState, storyFiles } from "./backupStore";

const db = openDatabase();

/** How often changed stories are copied to the backup folder while the app is open. */
const FOLDER_EVERY_MS = 2 * 60 * 1000;

export type FolderStatus =
  /** No folder chosen. */
  | "off"
  /** Copies are being kept. */
  | "on"
  /** The browser forgot its permission (it does after a restart); one click brings it back. */
  | "needs-permission"
  | "failed";

type Options = {
  /** Writes the open story's latest typing to browser storage, so the backup has it. Must not change between renders. */
  saveNow: () => Promise<void>;
  /** The story open now. Restore never changes it under the writer. */
  openProjectId: string | null;
};

// Keeps every story safe outside the browser: a backup file the writer
// downloads, copies kept in a folder they chose, and a gentle reminder when
// a week passes without either.
export function useBackup({ saveNow, openProjectId }: Options) {
  const [state, setState] = useState<BackupState | null>(null);
  const [folderStatus, setFolderStatus] = useState<FolderStatus>("off");
  const [due, setDue] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  // Goes up after a restore, so My Stories reads its list again.
  const [restoreCount, setRestoreCount] = useState(0);
  const stateRef = useRef<BackupState | null>(null);
  const running = useRef(false);

  const keep = useCallback(async (next: BackupState) => {
    stateRef.current = next;
    setState(next);
    await saveBackupState(db, next);
  }, []);

  const checkReminder = useCallback(async () => {
    const current = stateRef.current;
    const stories = await allStories(db);
    if (!current || !stories.ok) return;
    const latest = stories.value.reduce<string | null>((a, s) => (a && a > s.updatedAt ? a : s.updatedAt), null);
    setDue(reminderDue({ ...current, latestChangeAt: latest }, new Date()));
  }, []);

  /** Copies changed stories to the folder. Quiet: it never asks for permission itself. */
  const copyToFolder = useCallback(
    async (ask: boolean) => {
      const current = stateRef.current;
      if (!current?.folder || running.current) return;
      running.current = true;
      try {
        const folder = current.folder;
        if (!(await folderAllowed(folder, ask))) {
          setFolderStatus("needs-permission");
          return;
        }
        await saveNow();
        const stories = await allStories(db);
        if (!stories.ok) return setFolderStatus("failed");
        const pass = await copyChangedStories(stories.value, current.copies, {
          write: (name, bytes) => writeIntoFolder(folder, name, bytes),
          remove: (name) => removeFromFolder(folder, name),
        });
        const latest = stateRef.current ?? current;
        const allCopied = pass.error === null;
        await keep({
          ...latest,
          copies: pass.copies,
          // Every story has a copy now, so this counts as a full backup.
          lastBackupAt: allCopied ? new Date().toISOString() : latest.lastBackupAt,
        });
        setFolderStatus(allCopied ? "on" : pass.error?.kind === "permission-needed" ? "needs-permission" : "failed");
        await checkReminder();
      } finally {
        running.current = false;
      }
    },
    [checkReminder, keep, saveNow],
  );

  useEffect(() => {
    let stopped = false;
    void loadBackupState(db, new Date().toISOString()).then(async (loaded) => {
      if (stopped || !loaded.ok) return;
      stateRef.current = loaded.value;
      setState(loaded.value);
      if (loaded.value.folder && supportsBackupFolder()) await copyToFolder(false);
      else await checkReminder();
    });
    const timer = window.setInterval(() => void copyToFolder(false), FOLDER_EVERY_MS);
    // Leaving the app is a good moment for a copy: the writer may be about to close it.
    const onHidden = () => {
      if (document.visibilityState === "hidden") void copyToFolder(false);
    };
    document.addEventListener("visibilitychange", onHidden);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onHidden);
    };
  }, [checkReminder, copyToFolder]);

  const downloadAll = useCallback(async () => {
    setBusy(true);
    try {
      await saveNow();
      const stories = await allStories(db);
      if (!stories.ok) return setMessage(`The stories could not be read: ${stories.error.message}`);
      if (stories.value.length === 0) return setMessage("There are no stories in this browser yet.");
      const now = new Date();
      const zip = makeBackupZip(await storyFiles(stories.value), now);
      downloadFile(new Uint8Array(zip), backupZipName(now), "application/zip");
      const current = stateRef.current;
      if (current) await keep({ ...current, lastBackupAt: now.toISOString() });
      setMessage(
        `Backup of ${stories.value.length} ${stories.value.length === 1 ? "story" : "stories"} downloaded. Keep it somewhere safe, like Google Drive or a pen drive.`,
      );
      await checkReminder();
    } finally {
      setBusy(false);
    }
  }, [checkReminder, keep, saveNow]);

  const restore = useCallback(
    async (file: File) => {
      setBusy(true);
      try {
        await saveNow();
        const read = readBackupFile(new Uint8Array(await file.arrayBuffer()), file.name);
        if (!read.ok) return setMessage(read.error);
        const counts = await restoreStories(db, read.value, openProjectId, new Date().toISOString());
        setMessage(restoreMessage(counts));
        setRestoreCount((n) => n + 1);
      } finally {
        setBusy(false);
      }
    },
    [openProjectId, saveNow],
  );

  const chooseFolder = useCallback(async () => {
    const picked = await chooseBackupFolder();
    if (!picked.ok) {
      if (picked.error.kind !== "cancelled") setMessage("That folder cannot be used. Try another one, such as one in Documents.");
      return;
    }
    const current = stateRef.current;
    if (!current) return;
    // A different folder starts empty, so every story is copied again.
    await keep({ ...current, folder: picked.value, folderName: picked.value.name, copies: {} });
    await copyToFolder(true);
  }, [copyToFolder, keep]);

  const stopFolder = useCallback(async () => {
    const current = stateRef.current;
    if (!current) return;
    await keep({ ...current, folder: null, folderName: null, copies: {} });
    setFolderStatus("off");
  }, [keep]);

  const snooze = useCallback(async () => {
    const current = stateRef.current;
    if (current) await keep({ ...current, snoozedUntil: snoozeUntil(new Date()) });
    setDue(false);
  }, [keep]);

  return {
    supportsFolder: supportsBackupFolder(),
    folderName: state?.folder ? state.folderName : null,
    folderStatus: state?.folder ? folderStatus : ("off" as const),
    lastBackupAt: state?.lastBackupAt ?? null,
    reminderDue: due,
    busy,
    message,
    dismissMessage: () => setMessage(null),
    restoreCount,
    downloadAll,
    restore,
    chooseFolder,
    /** After a browser restart: one click gives the folder permission back. */
    allowFolder: () => copyToFolder(true),
    stopFolder,
    snooze,
  };
}
