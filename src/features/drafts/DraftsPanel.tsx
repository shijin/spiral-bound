import { useState } from "react";
import type { Revision, RevisionKind } from "../../core/revisions/revisions";
import type { Screenplay } from "../../core/model/screenplay";

type Props = {
  revisions: readonly Revision[];
  busy: boolean;
  onSaveNamed: (name: string) => void;
  onRename: (revisionId: string, name: string) => void;
  onRestore: (revisionId: string) => void;
  screenplayOf: (revisionId: string) => Screenplay | null;
};

const KIND_LABELS: Record<RevisionKind, string> = {
  auto: "Automatic checkpoint",
  save: "Saved to file",
  named: "Named draft",
  restore: "Before restoring",
  "pre-import": "Before importing",
  "pre-migration": "Before an update",
  recovered: "Recovered",
};

const buttonClass =
  "rounded-md border border-border-strong bg-bg px-3 py-1.5 text-label hover:bg-accent-subtle disabled:cursor-not-allowed disabled:opacity-50";
const inputClass = "rounded-md border border-border-strong bg-bg px-2 py-1.5 text-body text-text-primary";

function when(iso: string): string {
  return new Date(iso).toLocaleString([], { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

// Every earlier version of the script: look at one, give it a name, or
// bring it back. Nothing here deletes anything.
export function DraftsPanel({ revisions, busy, onSaveNamed, onRename, onRestore, screenplayOf }: Props) {
  const [newName, setNewName] = useState("");
  const [previewId, setPreviewId] = useState<string | null>(null);
  const preview = previewId ? screenplayOf(previewId) : null;
  const previewed = revisions.find((r) => r.id === previewId);

  const saveNamed = () => {
    if (!newName.trim()) return;
    onSaveNamed(newName);
    setNewName("");
  };

  return (
    <div className="flex flex-wrap justify-center gap-8 bg-bg-sunken p-8">
      <section className="flex w-96 flex-col gap-4" aria-label="Drafts">
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            saveNamed();
          }}
        >
          <input
            aria-label="Name for this draft"
            className={`${inputClass} flex-1`}
            placeholder="Name this draft, e.g. Mentor draft"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
          />
          <button type="submit" className={buttonClass} disabled={busy || !newName.trim()}>
            Keep as draft
          </button>
        </form>

        {revisions.length === 0 ? (
          <p className="text-body text-text-secondary">
            No drafts yet. One is kept each time you save to a file, and every ten minutes or so while you write.
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {revisions.map((r) => (
              <li
                key={r.id}
                data-testid="draft"
                className={`flex flex-col gap-2 rounded-md border p-3 ${r.id === previewId ? "border-accent" : "border-border-strong"}`}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-label">{r.name ?? KIND_LABELS[r.kind]}</span>
                  <span className="text-caption text-text-secondary">{when(r.createdAt)}</span>
                </div>
                <div className="text-caption text-text-secondary">
                  {r.name ? `${KIND_LABELS[r.kind]}, ` : ""}about {r.pageCount} {r.pageCount === 1 ? "page" : "pages"}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={buttonClass} onClick={() => setPreviewId(r.id)}>
                    Look
                  </button>
                  <button type="button" className={buttonClass} disabled={busy} onClick={() => onRestore(r.id)}>
                    Restore
                  </button>
                  <input
                    aria-label={`Name for the draft from ${when(r.createdAt)}`}
                    className={`${inputClass} min-w-0 flex-1`}
                    placeholder="Add a name"
                    defaultValue={r.name ?? ""}
                    onBlur={(e) => {
                      if (e.target.value.trim() !== (r.name ?? "")) onRename(r.id, e.target.value);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") e.currentTarget.blur();
                    }}
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-label="Draft preview" className="flex flex-col gap-2">
        {preview && previewed ? (
          <>
            <p className="text-label text-text-secondary">
              {previewed.name ?? KIND_LABELS[previewed.kind]}, {when(previewed.createdAt)}. Read only.
            </p>
            <div className="sp-page" data-testid="draft-preview">
              {preview.elements.map((el) => (
                <p key={el.id} className={`sp-el sp-${el.type}`} data-type={el.type}>
                  {el.content.map((run) => run.text).join("")}
                </p>
              ))}
            </div>
          </>
        ) : (
          <p className="w-[6in] text-body text-text-secondary">Choose Look on a draft to read it here.</p>
        )}
      </section>
    </div>
  );
}
