import { useEffect, useRef, useState } from "react";
import { PAGE_LAYOUTS } from "../../core/layout/pageSpec";
import { PAGE_SPECS, type PageSpecId } from "../../core/model/project";
import type { RecentProject } from "../../platform/storage/db";

type Props = {
  currentProjectId: string;
  busy: boolean;
  loadRecent: () => Promise<RecentProject[]>;
  onCreate: (title: string, pageSpec: PageSpecId) => void;
  onOpenRecent: (projectId: string) => void;
  onOpenFile: () => void;
  onImport: (file: File) => void;
};

const buttonClass =
  "rounded-md border border-border-strong bg-bg px-3 py-1.5 text-label hover:bg-accent-subtle disabled:cursor-not-allowed disabled:opacity-50";
const primaryClass = "rounded-md bg-accent px-3 py-1.5 text-label text-bg disabled:cursor-not-allowed disabled:opacity-50";
const inputClass = "rounded-md border border-border-strong bg-bg px-2 py-1.5 text-body text-text-primary";

function when(iso: string): string {
  return new Date(iso).toLocaleString([], { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

// The home screen: start a new script, open a file, or carry on with one
// kept in this browser.
export function MyStories({ currentProjectId, busy, loadRecent, onCreate, onOpenRecent, onOpenFile, onImport }: Props) {
  const [recent, setRecent] = useState<RecentProject[] | null>(null);
  const [title, setTitle] = useState("");
  const [pageSpec, setPageSpec] = useState<PageSpecId>("us-letter");
  const importInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancelled = false;
    void loadRecent().then((list) => {
      if (!cancelled) setRecent(list);
    });
    return () => {
      cancelled = true;
    };
  }, [loadRecent]);

  return (
    <div className="flex justify-center bg-bg-sunken p-8">
      <div className="flex w-[36rem] flex-col gap-8">
        <section aria-label="New script" className="flex flex-col gap-3">
          <h2 className="text-h2">New script</h2>
          <form
            className="flex flex-wrap items-end gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              onCreate(title, pageSpec);
              setTitle("");
            }}
          >
            <label htmlFor="new-title" className="flex flex-1 flex-col gap-1 text-label">
              Title
              <input
                id="new-title"
                className={inputClass}
                placeholder="Untitled"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </label>
            <label htmlFor="new-paper" className="flex flex-col gap-1 text-label">
              Paper
              <select
                id="new-paper"
                className={inputClass}
                value={pageSpec}
                onChange={(e) => setPageSpec(e.target.value as PageSpecId)}
              >
                {PAGE_SPECS.map((id) => (
                  <option key={id} value={id}>
                    {PAGE_LAYOUTS[id].label}
                  </option>
                ))}
              </select>
            </label>
            <button type="submit" className={primaryClass} disabled={busy}>
              Create
            </button>
          </form>
        </section>

        <section aria-label="Import a script" className="flex flex-col gap-3">
          <h2 className="text-h2">Bring in a script</h2>
          <p className="text-body text-text-secondary">
            From WriterSolo, WriterDuet, Final Draft, Fade In or Highland: save or export it there as a Final Draft
            (.fdx) or Fountain file, then import it here. It opens as a new script; the original file is not changed.
          </p>
          <div>
            <button type="button" className={buttonClass} disabled={busy} onClick={() => importInput.current?.click()}>
              Import a script (.fdx or .fountain)…
            </button>
            <input
              ref={importInput}
              type="file"
              accept=".fdx,.fountain,.spmd,.txt"
              aria-label="Script file to import"
              className="hidden"
              onChange={(e) => {
                const picked = e.target.files?.[0];
                e.target.value = "";
                if (picked) onImport(picked);
              }}
            />
          </div>
        </section>

        <section aria-label="Recent scripts" className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="text-h2">Recent</h2>
            <button type="button" className={buttonClass} disabled={busy} onClick={onOpenFile}>
              Open a file…
            </button>
          </div>
          {recent === null ? null : recent.length === 0 ? (
            <p className="text-body text-text-secondary">Scripts you work on appear here.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {recent.map((r) => (
                <li key={r.projectId}>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onOpenRecent(r.projectId)}
                    className="flex w-full items-baseline justify-between gap-3 rounded-md border border-border-strong bg-bg px-4 py-3 text-left hover:bg-accent-subtle disabled:opacity-50"
                  >
                    <span className="text-label">
                      {r.title}
                      {r.projectId === currentProjectId ? (
                        <span className="text-caption text-text-secondary"> (open now)</span>
                      ) : null}
                    </span>
                    <span className="text-caption text-text-secondary">{when(r.openedAt)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
