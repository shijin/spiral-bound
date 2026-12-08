import { useEffect, useRef, useState } from "react";
import { CloseIcon } from "../../ui/icons";
import { searchTerms, type GlossaryTerm } from "./glossary";
import type { GlossaryState } from "./useGlossary";

/** Asks the panel to show one term. The count lets the same term be asked for twice. */
export type TermRequest = { term: string; count: number } | null;

type Props = {
  state: GlossaryState;
  request: TermRequest;
  onLoad: (file: File) => void;
  onRemove: () => void;
  onClose: () => void;
  /** True while the panel plays its closing animation. */
  leaving?: boolean;
};

const buttonClass =
  "cursor-pointer rounded-md border border-border-strong bg-bg px-3 py-1.5 text-label hover:bg-accent-subtle focus-within:outline-2 focus-within:outline-accent";

// A file button: the input is hidden and its label is what the writer sees.
function LoadButton({ text, onLoad }: { text: string; onLoad: (file: File) => void }) {
  return (
    <label className={buttonClass}>
      {text}
      <input
        type="file"
        aria-label="Glossary file"
        accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
        className="sr-only"
        onChange={(e) => {
          const picked = e.target.files?.[0];
          if (picked) onLoad(picked);
          e.target.value = "";
        }}
      />
    </label>
  );
}

// The mentor's terms, kept open beside the script so a writer can check one
// without leaving the page they are on.
export function GlossaryPanel({ state, request, onLoad, onRemove, onClose, leaving = false }: Props) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const list = useRef<HTMLUListElement>(null);

  const glossary = state.status === "ready" ? state.glossary : null;
  const error = state.status === "ready" ? state.error : null;

  // Showing a term asked for elsewhere, such as from a character profile.
  const [shownRequest, setShownRequest] = useState<TermRequest>(null);
  if (request && request !== shownRequest) {
    setShownRequest(request);
    setQuery("");
    setOpen(new Set([request.term]));
  }
  useEffect(() => {
    if (!request) return;
    const item = list.current?.querySelector(`[data-term="${CSS.escape(request.term)}"]`);
    item?.scrollIntoView({ block: "start" });
  }, [request, glossary]);

  const toggle = (term: string) =>
    setOpen((was) => {
      const next = new Set(was);
      if (next.has(term)) next.delete(term);
      else next.add(term);
      return next;
    });

  const shown: GlossaryTerm[] = glossary ? searchTerms(glossary.terms, query) : [];

  return (
    <aside
      aria-label="Glossary"
      className={
        "flex w-96 shrink-0 flex-col border-l border-border-subtle bg-bg shadow-[-16px_0_40px_-20px_rgb(0_0_0/0.35)] " +
        (leaving ? "pointer-events-none animate-drawer-out" : "animate-drawer-in")
      }
    >
      <div className="flex items-center justify-between border-b border-border-subtle px-4 py-3">
        <h2 className="text-h4">Glossary</h2>
        <button
          type="button"
          aria-label="Close glossary"
          className="rounded-md p-1 text-text-secondary hover:bg-bg-sunken"
          onClick={onClose}
        >
          <CloseIcon />
        </button>
      </div>

      {error ? (
        <p role="alert" className="mx-4 mt-3 rounded-md bg-highlight-subtle px-3 py-2 text-meta text-text-primary">
          {error}
        </p>
      ) : null}

      {state.status === "loading" ? (
        <p className="p-4 text-body text-text-secondary">Opening…</p>
      ) : !glossary ? (
        <div className="flex flex-col items-start gap-3 p-4 text-body text-text-secondary">
          <p>Load the glossary file your mentor shared with you. It can be the Excel file (.xlsx) or a CSV.</p>
          <p>You only need to do this once. This browser keeps it for every script.</p>
          <LoadButton text="Load glossary file" onLoad={onLoad} />
        </div>
      ) : (
        <>
          <div className="border-b border-border-subtle p-3">
            <input
              type="search"
              aria-label="Search the glossary"
              placeholder={`Search ${glossary.terms.length} terms`}
              className="w-full rounded-md border border-border-strong bg-bg px-3 py-2 text-body text-text-primary placeholder:text-text-tertiary focus:border-accent focus:outline-none"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <ul ref={list} className="min-h-0 flex-1 overflow-auto p-2">
            {shown.length === 0 ? <li className="p-2 text-body text-text-secondary">No term matches that.</li> : null}
            {shown.map((t, i) => {
              const expanded = open.has(t.term);
              const id = `glossary-term-${i}`;
              return (
                <li key={`${t.term}-${i}`} data-term={t.term} className="border-b border-border-subtle last:border-0">
                  <button
                    type="button"
                    aria-expanded={expanded}
                    aria-controls={id}
                    className={
                      "flex w-full items-center justify-between gap-2 rounded-lg px-2 py-2 text-left text-label transition-colors duration-150 hover:bg-bg-sunken " +
                      (expanded ? "text-accent" : "text-text-primary")
                    }
                    onClick={() => toggle(t.term)}
                  >
                    {t.term}
                    {/* A plus that turns into a cross when the term is open. */}
                    <span
                      aria-hidden="true"
                      className={
                        "grid size-5 place-items-center text-body leading-none transition-transform duration-300 ease-(--ease-out-soft) " +
                        (expanded ? "rotate-45 text-accent" : "text-text-tertiary")
                      }
                    >
                      +
                    </span>
                  </button>
                  {expanded ? (
                    <div id={id} className="animate-reveal px-2 pb-3 text-meta whitespace-pre-line text-text-secondary">
                      {t.meaning}
                      {t.link ? (
                        <a
                          href={t.link}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-2 block text-label text-accent underline"
                        >
                          Read more (opens in a new tab)
                        </a>
                      ) : null}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
          <div className="flex flex-wrap items-center gap-2 border-t border-border-subtle p-3 text-caption text-text-secondary">
            <span className="min-w-0 flex-1 truncate" title={glossary.fileName}>
              From {glossary.fileName}
            </span>
            <LoadButton text="Load newer file" onLoad={onLoad} />
            <button type="button" className={buttonClass} onClick={onRemove}>
              Remove
            </button>
          </div>
        </>
      )}
    </aside>
  );
}
