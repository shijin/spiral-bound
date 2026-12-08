import { useState } from "react";
import {
  NOTE_KIND_LABELS,
  NOTE_KINDS,
  changeNote,
  filterNotes,
  makeNote,
  noteHeading,
  targetFromKey,
  targetKey,
  type Note,
  type NoteChange,
  type NoteKind,
  type NoteTarget,
} from "./notes";

/** What a note can be about, with names to show. */
export type NoteTargets = {
  characters: readonly { id: string; name: string }[];
  scenes: readonly { id: string; label: string }[];
  sequences: readonly { id: string; name: string }[];
};

type Props = {
  notes: readonly Note[];
  targets: NoteTargets;
  readOnly: boolean;
  onChange: (next: Note[]) => void;
};

const inputClass =
  "w-full rounded-md border border-border-strong bg-bg px-3 py-2 text-body text-text-primary placeholder:text-text-tertiary focus:border-accent focus:outline-none disabled:opacity-60";
const selectClass = "rounded-md border border-border-strong bg-bg px-2 py-1.5 text-meta text-text-primary disabled:opacity-60";
const buttonClass =
  "rounded-md border border-border-strong bg-bg px-3 py-1.5 text-label hover:bg-accent-subtle disabled:cursor-not-allowed disabled:opacity-50";

function when(iso: string): string {
  return new Date(iso).toLocaleString([], { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

function aboutLabel(about: NoteTarget, targets: NoteTargets): string {
  if (about.kind === "story") return "The whole story";
  if (about.kind === "character") return targets.characters.find((c) => c.id === about.id)?.name || "A removed character";
  if (about.kind === "scene") return targets.scenes.find((s) => s.id === about.id)?.label || "A removed scene";
  return targets.sequences.find((s) => s.id === about.id)?.name || "A removed sequence";
}

/** The choices for "About", grouped. The note's own target stays listed even if it was removed. */
function AboutOptions({ targets, keep }: { targets: NoteTargets; keep?: NoteTarget }) {
  const keepKey = keep ? targetKey(keep) : null;
  const listed = new Set([
    "story",
    ...targets.characters.map((c) => `character:${c.id}`),
    ...targets.scenes.map((s) => `scene:${s.id}`),
    ...targets.sequences.map((s) => `sequence:${s.id}`),
  ]);
  return (
    <>
      <option value="story">The whole story</option>
      {keep && keepKey && !listed.has(keepKey) ? <option value={keepKey}>{aboutLabel(keep, targets)}</option> : null}
      {targets.characters.length > 0 ? (
        <optgroup label="Characters">
          {targets.characters.map((c) => (
            <option key={c.id} value={`character:${c.id}`}>
              {c.name || "Unnamed"}
            </option>
          ))}
        </optgroup>
      ) : null}
      {targets.sequences.length > 0 ? (
        <optgroup label="Sequences">
          {targets.sequences.map((s) => (
            <option key={s.id} value={`sequence:${s.id}`}>
              {s.name || "Untitled sequence"}
            </option>
          ))}
        </optgroup>
      ) : null}
      {targets.scenes.length > 0 ? (
        <optgroup label="Scenes">
          {targets.scenes.map((s) => (
            <option key={s.id} value={`scene:${s.id}`}>
              {s.label}
            </option>
          ))}
        </optgroup>
      ) : null}
    </>
  );
}

// Research, ideas, fragments and learnings that belong with this script.
// Each note can be about the whole story or one character, scene or sequence.
export function NotebookPanel({ notes, targets, readOnly, onChange }: Props) {
  const [selectedId, setSelectedId] = useState<string | null>(() => filterNotes(notes, { query: "", kind: null, about: null })[0]?.id ?? null);
  const [query, setQuery] = useState("");
  const [kindFilter, setKindFilter] = useState<NoteKind | "">("");
  const [aboutFilter, setAboutFilter] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);

  const shown = filterNotes(notes, {
    query,
    kind: kindFilter || null,
    about: aboutFilter ? targetFromKey(aboutFilter) : null,
  });
  const selected = notes.find((n) => n.id === selectedId) ?? null;

  const create = () => {
    if (readOnly) return;
    // A new note starts about whatever the list is narrowed to.
    const about = aboutFilter ? targetFromKey(aboutFilter) : { kind: "story" as const };
    const note = makeNote(about, new Date().toISOString(), kindFilter || "general");
    onChange([note, ...notes]);
    setSelectedId(note.id);
    setQuery("");
    setConfirmDelete(false);
  };

  const edit = (change: NoteChange) => {
    if (readOnly || !selected) return;
    onChange(changeNote(notes, selected.id, change, new Date().toISOString()));
  };

  return (
    <div className="flex h-full min-h-0 bg-bg-sunken">
      <aside aria-label="Notes" className="flex w-80 shrink-0 flex-col border-r border-border-subtle bg-bg">
        <div className="flex flex-col gap-2 border-b border-border-subtle p-3">
          <div className="flex gap-2">
            <input
              type="search"
              aria-label="Search notes"
              placeholder="Search notes"
              className={inputClass}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <button type="button" className={`${buttonClass} shrink-0`} disabled={readOnly} onClick={create}>
              New note
            </button>
          </div>
          <div className="flex gap-2">
            <select
              aria-label="Show kind"
              className={`${selectClass} min-w-0 flex-1`}
              value={kindFilter}
              onChange={(e) => setKindFilter(e.target.value as NoteKind | "")}
            >
              <option value="">All kinds</option>
              {NOTE_KINDS.map((k) => (
                <option key={k} value={k}>
                  {NOTE_KIND_LABELS[k]}
                </option>
              ))}
            </select>
            <select
              aria-label="Show notes about"
              className={`${selectClass} min-w-0 flex-1`}
              value={aboutFilter}
              onChange={(e) => setAboutFilter(e.target.value)}
            >
              <option value="">About anything</option>
              <AboutOptions targets={targets} />
            </select>
          </div>
        </div>
        <ul className="min-h-0 flex-1 overflow-auto p-2">
          {shown.length === 0 ? (
            <li className="p-2 text-meta text-text-secondary">
              {notes.length === 0
                ? "No notes yet. Keep research, ideas, cut scenes and lessons here, next to the script."
                : "No note matches."}
            </li>
          ) : null}
          {shown.map((n) => (
            <li key={n.id}>
              <button
                type="button"
                aria-current={n.id === selectedId ? "true" : undefined}
                className={`flex w-full flex-col gap-0.5 rounded-lg px-3 py-2 text-left ${n.id === selectedId ? "bg-accent-subtle" : "hover:bg-bg-sunken"}`}
                onClick={() => {
                  setSelectedId(n.id);
                  setConfirmDelete(false);
                }}
              >
                <span className="truncate text-label text-text-primary">{noteHeading(n)}</span>
                <span className="truncate text-caption text-text-secondary">
                  {NOTE_KIND_LABELS[n.kind]} · {aboutLabel(n.about, targets)}
                </span>
                <span className="text-caption text-text-tertiary">{when(n.updatedAt)}</span>
              </button>
            </li>
          ))}
        </ul>
      </aside>

      <section aria-label="Note" className="min-w-0 flex-1 overflow-auto">
        {selected ? (
          <div className="mx-auto flex h-full max-w-3xl flex-col gap-4 p-8">
            <input
              aria-label="Note title"
              placeholder="Title"
              className="w-full rounded-md border border-transparent bg-transparent px-2 py-1 text-h2 text-text-primary placeholder:text-text-tertiary hover:border-border-subtle focus:border-accent focus:outline-none disabled:opacity-60"
              value={selected.title}
              disabled={readOnly}
              onChange={(e) => edit({ title: e.target.value })}
            />
            <div className="flex flex-wrap items-center gap-4 px-2 text-meta text-text-secondary">
              <label className="flex items-center gap-2">
                Kind
                <select
                  aria-label="Note kind"
                  className={selectClass}
                  value={selected.kind}
                  disabled={readOnly}
                  onChange={(e) => edit({ kind: e.target.value as NoteKind })}
                >
                  {NOTE_KINDS.map((k) => (
                    <option key={k} value={k}>
                      {NOTE_KIND_LABELS[k]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex items-center gap-2">
                About
                <select
                  aria-label="Note about"
                  className={`${selectClass} max-w-72`}
                  value={targetKey(selected.about)}
                  disabled={readOnly}
                  onChange={(e) => edit({ about: targetFromKey(e.target.value) })}
                >
                  <AboutOptions targets={targets} keep={selected.about} />
                </select>
              </label>
            </div>
            <textarea
              aria-label="Note text"
              placeholder="Write anything: research, an idea, a line of dialogue, a lesson learned…"
              className={`${inputClass} min-h-80 flex-1 resize-none bg-bg-elevated leading-relaxed`}
              value={selected.body}
              disabled={readOnly}
              onChange={(e) => edit({ body: e.target.value })}
            />
            {confirmDelete ? (
              <div role="alert" className="flex flex-wrap items-center gap-3 text-body">
                <span>Delete this note? It cannot be brought back.</span>
                <button
                  type="button"
                  className={`${buttonClass} border-error text-error`}
                  onClick={() => {
                    onChange(notes.filter((n) => n.id !== selected.id));
                    setSelectedId(null);
                    setConfirmDelete(false);
                  }}
                >
                  Yes, delete
                </button>
                <button type="button" className={buttonClass} onClick={() => setConfirmDelete(false)}>
                  Keep it
                </button>
              </div>
            ) : (
              <div>
                <button type="button" className={buttonClass} disabled={readOnly} onClick={() => setConfirmDelete(true)}>
                  Delete note
                </button>
              </div>
            )}
          </div>
        ) : (
          <p className="p-8 text-body text-text-secondary">Choose a note, or press New note.</p>
        )}
      </section>
    </div>
  );
}
