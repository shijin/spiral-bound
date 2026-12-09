import { useRef } from "react";
import { PRODUCT_NAME } from "../../config/product";
import { daysAgo } from "./backup";
import type { useBackup } from "./useBackup";

type Backup = ReturnType<typeof useBackup>;

const buttonClass =
  "rounded-md border border-border-strong bg-bg px-3 py-1.5 text-label hover:bg-accent-subtle disabled:cursor-not-allowed disabled:opacity-50";
const smallButton = "rounded-md border border-border-strong bg-bg px-3 py-1 text-label hover:bg-accent-subtle";
const primarySmall = "rounded-md bg-accent px-3 py-1 text-label text-bg";

function when(iso: string): string {
  return new Date(iso).toLocaleString([], { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

// The Backups part of My Stories: download every story in one file, bring
// them back from one, and keep automatic copies in a folder.
export function BackupSection({ backup }: { backup: Backup }) {
  const restoreInput = useRef<HTMLInputElement>(null);
  const last = backup.lastBackupAt;

  return (
    <section aria-label="Backups" className="flex flex-col gap-3">
      <h2 className="text-h2">Backups</h2>
      <p className="text-body text-text-secondary">
        Your stories live in this browser. A backup keeps them safe if the browser is cleared or the computer is lost.{" "}
        <span data-testid="last-backup">
          {last ? `Last backup: ${daysAgo(last, new Date())} (${when(last)}).` : "No backup yet."}
        </span>
      </p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={buttonClass} disabled={backup.busy} onClick={() => void backup.downloadAll()}>
          Back up all stories
        </button>
        <button type="button" className={buttonClass} disabled={backup.busy} onClick={() => restoreInput.current?.click()}>
          Restore from a backup…
        </button>
        <input
          ref={restoreInput}
          type="file"
          accept=".zip,.spiral"
          aria-label="Backup file to restore"
          className="hidden"
          onChange={(e) => {
            const picked = e.target.files?.[0];
            e.target.value = "";
            if (picked) void backup.restore(picked);
          }}
        />
      </div>

      <div className="flex flex-col gap-2 rounded-md border border-border-strong bg-bg px-4 py-3">
        <span className="text-label">Automatic copies in a folder</span>
        {!backup.supportsFolder ? (
          <p className="text-caption text-text-secondary">
            This works in Chrome and Edge. In this browser, use &ldquo;Back up all stories&rdquo; now and then.
          </p>
        ) : backup.folderStatus === "off" ? (
          <>
            <p className="text-caption text-text-secondary">
              Pick a folder once, and {PRODUCT_NAME} keeps a copy of every story there, updated every few minutes. A
              Google Drive or OneDrive folder on your computer also puts the copies online.
            </p>
            <div>
              <button type="button" className={smallButton} onClick={() => void backup.chooseFolder()}>
                Choose a folder…
              </button>
            </div>
          </>
        ) : (
          <>
            <p data-testid="folder-status" className={`text-caption ${backup.folderStatus === "on" ? "text-text-secondary" : "text-warning"}`}>
              {backup.folderStatus === "on"
                ? `Copies are kept in the folder “${backup.folderName}”.`
                : backup.folderStatus === "needs-permission"
                  ? `Copies to “${backup.folderName}” are paused until you allow it again. Browsers ask after a restart.`
                  : `The last copy to “${backup.folderName}” failed. Check the folder still exists, or choose another.`}
            </p>
            <div className="flex flex-wrap gap-2">
              {backup.folderStatus !== "on" ? (
                <button type="button" className={primarySmall} onClick={() => void backup.allowFolder()}>
                  Allow and copy now
                </button>
              ) : null}
              <button type="button" className={smallButton} onClick={() => void backup.chooseFolder()}>
                Change folder…
              </button>
              <button type="button" className={smallButton} onClick={() => void backup.stopFolder()}>
                Stop copying
              </button>
            </div>
          </>
        )}
      </div>
    </section>
  );
}

// Shown above the page after a week with changes and no backup. It never
// blocks writing, and "Later" puts it off for a day.
export function BackupReminder({ backup, onOpenBackups }: { backup: Backup; onOpenBackups: () => void }) {
  if (backup.folderStatus === "needs-permission") {
    return (
      <div role="status" aria-label="Backup paused" className="flex flex-wrap items-center justify-center gap-3 bg-accent-subtle px-4 py-2 text-label">
        <span>Automatic copies to &ldquo;{backup.folderName}&rdquo; are paused.</span>
        <button type="button" className={primarySmall} onClick={() => void backup.allowFolder()}>
          Allow
        </button>
      </div>
    );
  }
  if (!backup.reminderDue) return null;
  const last = backup.lastBackupAt;
  return (
    <div role="status" aria-label="Backup reminder" className="flex flex-wrap items-center justify-center gap-3 bg-accent-subtle px-4 py-2 text-label">
      <span>
        {last ? `Your stories were last backed up ${daysAgo(last, new Date())}.` : "Your stories have not been backed up yet."}{" "}
        A backup keeps them safe if this browser is cleared.
      </span>
      <button type="button" className={primarySmall} disabled={backup.busy} onClick={() => void backup.downloadAll()}>
        Back up now
      </button>
      <button type="button" className={smallButton} onClick={onOpenBackups}>
        Backup options
      </button>
      <button type="button" className={smallButton} onClick={() => void backup.snooze()}>
        Later
      </button>
    </div>
  );
}
