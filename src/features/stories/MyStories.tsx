import { useEffect, useRef, useState, type ReactNode } from "react";
import { PAGE_LAYOUTS } from "../../core/layout/pageSpec";
import { PAGE_SPECS, type PageSpecId } from "../../core/model/project";
import type { StoryListItem } from "../project/useProject";

type Props = {
  currentProjectId: string;
  busy: boolean;
  loadRecent: () => Promise<StoryListItem[]>;
  onRename: (projectId: string, title: string) => Promise<void>;
  onDuplicate: (projectId: string) => Promise<void>;
  onRemove: (projectId: string) => Promise<void>;
  onCreate: (title: string, pageSpec: PageSpecId) => void;
  onOpenRecent: (projectId: string) => void;
  onOpenFile: () => void;
  onImport: (file: File) => void;
  /** The Backups part, shown below the list. */
  backups: ReactNode;
  /** The Install the app part, shown last. */
  install: ReactNode;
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
export function MyStories({
  currentProjectId,
  busy,
  loadRecent,
  onCreate,
  onOpenRecent,
  onOpenFile,
  onImport,
  onRename,
  onDuplicate,
  onRemove,
  backups,
  install,
}: Props) {
  const [recent, setRecent] = useState<StoryListItem[] | null>(null);
  // Goes up after a rename, copy or removal, so the list is read again.
  const [listVersion, setListVersion] = useState(0);
  const afterwards = (action: Promise<void>) => void action.then(() => setListVersion((n) => n + 1));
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
  }, [loadRecent, listVersion]);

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
                <StoryRow
                  key={r.projectId}
                  story={r}
                  isOpen={r.projectId === currentProjectId}
                  busy={busy}
                  onOpen={() => onOpenRecent(r.projectId)}
                  onRename={(title) => afterwards(onRename(r.projectId, title))}
                  onDuplicate={() => afterwards(onDuplicate(r.projectId))}
                  onRemove={() => afterwards(onRemove(r.projectId))}
                />
              ))}
            </ul>
          )}
        </section>

        {backups}
        {install}
      </div>
    </div>
  );
}

const linkClass = "rounded px-2 py-1 text-caption text-text-secondary hover:bg-bg-sunken hover:text-text-primary disabled:opacity-50";

// One script in the list: open it, or rename, copy or remove it.
function StoryRow(props: {
  story: StoryListItem;
  isOpen: boolean;
  busy: boolean;
  onOpen: () => void;
  onRename: (title: string) => void;
  onDuplicate: () => void;
  onRemove: () => void;
}) {
  const { story } = props;
  const [mode, setMode] = useState<"idle" | "rename" | "remove">("idle");
  const [title, setTitle] = useState(story.title);

  return (
    <li data-testid="story" className="flex flex-col gap-2 rounded-md border border-border-strong bg-bg px-4 py-3">
      {mode === "rename" ? (
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            props.onRename(title);
            setMode("idle");
          }}
        >
          <input
            aria-label="New title"
            autoFocus
            className={`${inputClass} flex-1`}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <button type="submit" className={primaryClass} disabled={props.busy}>
            Rename
          </button>
          <button type="button" className={buttonClass} onClick={() => setMode("idle")}>
            Cancel
          </button>
        </form>
      ) : (
        <button
          type="button"
          disabled={props.busy}
          onClick={props.onOpen}
          className="flex w-full items-baseline justify-between gap-3 text-left disabled:opacity-50"
        >
          <span className="text-label hover:underline">
            {story.title}
            {props.isOpen ? <span className="text-caption text-text-secondary"> (open now)</span> : null}
          </span>
          <span className="shrink-0 text-caption text-text-secondary">{when(story.changedAt ?? story.openedAt)}</span>
        </button>
      )}

      <div className="flex flex-wrap items-center gap-1">
        <span className={`mr-auto text-caption ${story.savedToFile ? "text-text-secondary" : "text-warning"}`}>
          {story.savedToFile ? "Saved to a file" : "Only in this browser, not saved to a file"}
        </span>
        <button
          type="button"
          aria-label={`Rename ${story.title}`}
          className={linkClass}
          disabled={props.busy}
          onClick={() => {
            setTitle(story.title);
            setMode("rename");
          }}
        >
          Rename
        </button>
        <button type="button" aria-label={`Duplicate ${story.title}`} className={linkClass} disabled={props.busy} onClick={props.onDuplicate}>
          Duplicate
        </button>
        <button
          type="button"
          aria-label={`Remove ${story.title}`}
          title={props.isOpen ? "Open another script first" : undefined}
          className={linkClass}
          disabled={props.busy || props.isOpen}
          onClick={() => setMode("remove")}
        >
          Remove
        </button>
      </div>

      {mode === "remove" ? (
        <div role="alert" className="flex flex-col gap-2 rounded-md bg-highlight-subtle p-3 text-meta text-text-primary">
          <p>
            Remove &ldquo;{story.title}&rdquo; from this browser?{" "}
            {story.savedToFile
              ? "The file you saved stays on your computer, and you can open it again."
              : "It was never saved to a file, so it will be gone for good."}
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              className={`${buttonClass} border-error text-error`}
              onClick={() => {
                props.onRemove();
                setMode("idle");
              }}
            >
              Yes, remove
            </button>
            <button type="button" className={buttonClass} onClick={() => setMode("idle")}>
              Keep it
            </button>
          </div>
        </div>
      ) : null}
    </li>
  );
}
