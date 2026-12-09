import { useEffect, useMemo, useRef, useState } from "react";
import { PRODUCT_NAME } from "../../config/product";
import "../../editor/editor.css";
import type { ScreenplayElement } from "../../core/model/screenplay";
import { lockComment, MAX_COMMENT_LENGTH, unlockComments, type ReviewComment } from "./comments";
import { addComment, listComments, openShare, type ReviewError } from "./reviewApi";
import { unlockPayload } from "./secrets";
import type { SharedSnapshot } from "./shares";
import { readSnapshot, sceneOfEach } from "./snapshot";

// The page a reviewer opens from a share link: no install, no account. It
// never touches the reviewer's own stories, if they have any in this browser.

const NAME_KEY = "spiral-bound:reviewer-name";
const passKey = (id: string) => `spiral-bound:review-pass:${id}`;

type Stage =
  | { readonly s: "gate"; readonly problem: string | null }
  | { readonly s: "opening" }
  | { readonly s: "reading"; readonly snapshot: SharedSnapshot; readonly passcode: string; readonly expiresAt: string };

const buttonClass =
  "inline-flex h-8 items-center rounded-lg border border-border-subtle bg-bg px-3 text-label font-medium text-text-primary transition-colors hover:border-border-strong disabled:cursor-not-allowed disabled:opacity-50";
const primaryClass =
  "inline-flex h-8 items-center rounded-lg bg-accent px-3.5 text-label font-semibold text-on-primary transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50";
const fieldClass =
  "w-full rounded-lg border border-border-subtle bg-bg-sunken px-2.5 py-2 text-meta text-text-primary placeholder:text-text-tertiary focus:border-accent focus:outline-none";

function openProblem(error: ReviewError | "cannot-unlock" | "unreadable"): string {
  switch (error) {
    case "no-access":
      return "That passcode did not work. After 10 wrong tries the share locks for 15 minutes.";
    case "gone":
      return "This share has been deleted or has expired.";
    case "offline":
      return "Could not reach the review service. Check your internet connection and try again.";
    case "cannot-unlock":
      return "The link looks incomplete. Ask the writer to send it again.";
    case "unreadable":
      return "This share was made by a newer version of the app. Reload the page and try again.";
    default:
      return "Something went wrong. Try again in a minute.";
  }
}

function when(iso: string): string {
  return new Date(iso).toLocaleString([], { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

export function ReviewerApp({ id, linkKey }: { id: string; linkKey: string }) {
  // A reload within the same tab opens straight away with the passcode kept for it.
  const [kept] = useState(() => (localStorage.getItem(NAME_KEY) ? sessionStorage.getItem(passKey(id)) : null));
  const [stage, setStage] = useState<Stage>(kept ? { s: "opening" } : { s: "gate", problem: null });
  const [name, setName] = useState(() => localStorage.getItem(NAME_KEY) ?? "");

  const load = async (passcode: string) => {
    const opened = await openShare(id, passcode);
    if (!opened.ok) {
      sessionStorage.removeItem(passKey(id));
      setStage({ s: "gate", problem: openProblem(opened.error) });
      return;
    }
    const unlocked = await unlockPayload(opened.value.payload, linkKey, passcode);
    if (!unlocked.ok) {
      setStage({ s: "gate", problem: openProblem("cannot-unlock") });
      return;
    }
    const snapshot = readSnapshot(unlocked.value);
    if (!snapshot) {
      setStage({ s: "gate", problem: openProblem("unreadable") });
      return;
    }
    // Kept for this tab only, so a reload does not ask again.
    sessionStorage.setItem(passKey(id), passcode);
    document.title = `${snapshot.title} · ${PRODUCT_NAME}`;
    setStage({ s: "reading", snapshot, passcode, expiresAt: opened.value.expiresAt });
  };

  const reopened = useRef(false);
  useEffect(() => {
    if (reopened.current || !kept) return;
    reopened.current = true;
    void load(kept);
    // Runs once, on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const rename = (next: string) => {
    setName(next);
    localStorage.setItem(NAME_KEY, next.trim());
  };

  if (stage.s === "reading") {
    return <Reader id={id} linkKey={linkKey} stage={stage} name={name} onRename={rename} />;
  }
  return (
    <Gate
      busy={stage.s === "opening"}
      problem={stage.s === "gate" ? stage.problem : null}
      name={name}
      onOpen={(passcode, who) => {
        rename(who);
        setStage({ s: "opening" });
        void load(passcode);
      }}
    />
  );
}

function Gate(props: { busy: boolean; problem: string | null; name: string; onOpen: (passcode: string, name: string) => void }) {
  const [passcode, setPasscode] = useState("");
  const [name, setName] = useState(props.name);
  const ready = /^\d{6}$/.test(passcode) && name.trim() !== "";
  return (
    <main className="grid min-h-screen place-items-center bg-bg p-6 text-text-primary">
      <form
        aria-label="Open a shared script"
        className="w-full max-w-sm rounded-2xl border border-border-subtle bg-bg-elevated p-6 shadow-lg shadow-black/20"
        onSubmit={(e) => {
          e.preventDefault();
          if (ready) props.onOpen(passcode, name.trim());
        }}
      >
        <h1 className="text-micro font-bold tracking-widest text-accent uppercase">Opening a shared script</h1>
        <p className="mt-2 text-meta text-text-secondary">
          A writer shared this with you through {PRODUCT_NAME}. You need the passcode they sent with the link.
        </p>
        <label className="mt-4 flex flex-col gap-1.5 text-caption text-text-secondary">
          Passcode from the writer
          <input
            autoFocus
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={7}
            placeholder="6 digits"
            className={`${fieldClass} font-mono text-h2 tracking-[0.4em]`}
            value={passcode}
            onChange={(e) => setPasscode(e.target.value.replace(/\D/g, "").slice(0, 6))}
          />
        </label>
        <label className="mt-3 flex flex-col gap-1.5 text-caption text-text-secondary">
          Your name, shown on your comments
          <input className={fieldClass} placeholder="For example: Anu" value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <button type="submit" className={`${primaryClass} mt-4`} disabled={!ready || props.busy}>
          {props.busy ? "Opening…" : "Open"}
        </button>
        {props.problem ? (
          <p role="alert" className="mt-3 text-meta text-error">
            {props.problem}
          </p>
        ) : null}
      </form>
    </main>
  );
}

type Selection = { readonly sceneId: string; readonly elementId: string | null };

function Reader(props: {
  id: string;
  linkKey: string;
  stage: Extract<Stage, { s: "reading" }>;
  name: string;
  onRename: (name: string) => void;
}) {
  const { snapshot, passcode, expiresAt } = props.stage;
  const sceneOf = useMemo(() => sceneOfEach(snapshot), [snapshot]);
  const headings = snapshot.elements.filter((e) => e.type === "sceneHeading");
  const [selected, setSelected] = useState<Selection | null>(() => {
    const first = headings[0];
    return first ? { sceneId: first.id, elementId: null } : null;
  });
  const [comments, setComments] = useState<ReviewComment[]>([]);
  const [loadProblem, setLoadProblem] = useState<string | null>(null);
  const [editingName, setEditingName] = useState(false);

  const refresh = async () => {
    const listed = await listComments(props.id, { passcode });
    if (!listed.ok) {
      setLoadProblem(openProblem(listed.error));
      return;
    }
    setLoadProblem(null);
    setComments(await unlockComments(listed.value, props.linkKey, passcode));
  };
  const loaded = useRef(false);
  useEffect(() => {
    if (loaded.current) return;
    loaded.current = true;
    void refresh();
    // Loads once on opening; the Refresh button fetches again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const countByLine = new Map<string, number>();
  for (const c of comments) if (c.elementId) countByLine.set(c.elementId, (countByLine.get(c.elementId) ?? 0) + 1);
  const pick = (el: ScreenplayElement) => {
    const sceneId = sceneOf.get(el.id);
    if (sceneId) setSelected({ sceneId, elementId: el.id });
  };
  const jump = (sceneId: string) => {
    setSelected({ sceneId, elementId: null });
    document.getElementById(`el-${sceneId}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="flex h-screen flex-col bg-bg text-text-primary">
      <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-border-subtle px-4">
        <div className="flex min-w-0 items-center gap-3">
          <div aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-lg bg-highlight text-caption font-extrabold text-white">
            {PRODUCT_NAME.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase()}
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-label font-semibold">
              {snapshot.title} · {snapshot.kind === "script" ? "Whole script" : "One scene"}
            </h1>
            <p className="truncate text-micro text-text-tertiary">
              {[snapshot.writer && `Shared by ${snapshot.writer}`, `deletes ${new Date(expiresAt).toLocaleDateString([], { day: "numeric", month: "short" })}`, snapshot.note && `"${snapshot.note}"`]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {editingName ? (
            <input
              autoFocus
              aria-label="Your name"
              className={`${fieldClass} w-40 py-1`}
              defaultValue={props.name}
              onBlur={(e) => {
                if (e.target.value.trim()) props.onRename(e.target.value.trim());
                setEditingName(false);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.currentTarget.blur();
              }}
            />
          ) : (
            <button type="button" className="text-meta text-text-secondary hover:text-text-primary" onClick={() => setEditingName(true)}>
              Commenting as <b className="text-text-primary">{props.name}</b>
            </button>
          )}
          {headings.length > 1 ? (
            <select
              aria-label="Jump to scene"
              className="h-8 rounded-lg border border-border-subtle bg-bg px-2 text-label text-text-primary"
              value=""
              onChange={(e) => jump(e.target.value)}
            >
              <option value="" disabled>
                Jump to scene
              </option>
              {headings.map((h) => (
                <option key={h.id} value={h.id}>
                  {snapshot.sceneNumbers[h.id] ?? ""}. {h.content.map((r) => r.text).join("")}
                </option>
              ))}
            </select>
          ) : null}
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <main className="sp-desk min-w-0 flex-1 overflow-auto">
          <div className="sp-page sp-numbers-left" aria-label="Shared script" data-testid="shared-page">
            {snapshot.elements.map((el) => {
              const count = countByLine.get(el.id) ?? 0;
              const isSelected = selected?.elementId === el.id;
              return (
                <p
                  key={el.id}
                  id={`el-${el.id}`}
                  data-testid="shared-line"
                  data-number={el.type === "sceneHeading" ? snapshot.sceneNumbers[el.id] : undefined}
                  className={`sp-el sp-${el.type} relative cursor-pointer`}
                  style={{
                    background: isSelected ? "rgb(255 91 34 / 0.22)" : count > 0 ? "rgb(255 91 34 / 0.10)" : undefined,
                    borderRadius: 2,
                  }}
                  onClick={() => pick(el)}
                >
                  {el.content.map((run, i) => (
                    <span
                      key={i}
                      className={[
                        run.marks?.includes("bold") ? "font-bold" : "",
                        run.marks?.includes("italic") ? "italic" : "",
                        run.marks?.includes("underline") ? "underline" : "",
                      ].join(" ")}
                    >
                      {run.text}
                    </span>
                  ))}
                  {count > 0 ? (
                    <span
                      aria-label={`${count} ${count === 1 ? "comment" : "comments"}`}
                      className="absolute top-0 -left-[0.55in] grid size-5 place-items-center rounded-full bg-accent font-sans text-micro font-bold text-on-primary"
                    >
                      {count}
                    </span>
                  ) : null}
                </p>
              );
            })}
          </div>
        </main>
        <CommentsSide
          {...props}
          snapshot={snapshot}
          passcode={passcode}
          selected={selected}
          comments={comments}
          loadProblem={loadProblem}
          onRefresh={() => void refresh()}
          onWholeScene={() => selected && setSelected({ sceneId: selected.sceneId, elementId: null })}
        />
      </div>
    </div>
  );
}

function CommentsSide(props: {
  id: string;
  linkKey: string;
  name: string;
  snapshot: SharedSnapshot;
  passcode: string;
  selected: Selection | null;
  comments: readonly ReviewComment[];
  loadProblem: string | null;
  onRefresh: () => void;
  onWholeScene: () => void;
}) {
  const { snapshot, selected } = props;
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const element = selected?.elementId ? snapshot.elements.find((e) => e.id === selected.elementId) : undefined;
  const quote = element ? element.content.map((r) => r.text).join("") : "";
  const here = selected ? props.comments.filter((c) => c.sceneId === selected.sceneId) : [];
  const number = selected ? snapshot.sceneNumbers[selected.sceneId] : undefined;
  const onLine = Boolean(element && element.type !== "sceneHeading");

  const post = async () => {
    if (!selected || !text.trim()) return;
    setBusy(true);
    setProblem(null);
    const body = await lockComment(
      { name: props.name, text, sceneId: selected.sceneId, elementId: onLine ? selected.elementId : null, quote: onLine ? quote : "" },
      props.linkKey,
      props.passcode,
    );
    const result = await addComment(props.id, props.passcode, body);
    setBusy(false);
    if (!result.ok) {
      setProblem(openProblem(result.error));
      return;
    }
    setText("");
    props.onRefresh();
  };

  return (
    <aside aria-label="Comments" className="flex w-96 shrink-0 flex-col gap-3 overflow-auto border-l border-border-subtle bg-bg p-4">
      <div className="flex items-center justify-between">
        <h2 className="text-micro font-bold tracking-widest text-accent uppercase">
          {selected ? `Comments on scene ${number ?? ""}` : "Comments"}
        </h2>
        <button type="button" className={buttonClass} onClick={props.onRefresh}>
          Refresh
        </button>
      </div>
      <p className="text-caption text-text-tertiary">{props.comments.length} in all. Click any line in the script to comment on it.</p>
      {props.loadProblem ? (
        <p role="alert" className="text-meta text-error">
          {props.loadProblem}
        </p>
      ) : null}
      <ul className="flex flex-col gap-2" aria-label="Comments on this scene">
        {here.map((c) => (
          <li key={c.id} data-testid="comment" className="rounded-xl border border-border-subtle bg-bg-elevated p-3">
            <div className="flex items-baseline gap-2">
              <span className="text-label font-semibold">{c.name}</span>
              <span className="truncate text-micro text-text-tertiary">
                {c.elementId ? `on "${c.quote.slice(0, 40)}${c.quote.length > 40 ? "…" : ""}"` : "whole scene"} · {when(c.createdAt)}
              </span>
            </div>
            <p className="mt-1 text-meta whitespace-pre-wrap text-text-primary">{c.text}</p>
          </li>
        ))}
        {selected && here.length === 0 ? <li className="text-meta text-text-secondary">No comments on this scene yet.</li> : null}
      </ul>

      {selected ? (
        <div className="mt-1 flex flex-col gap-2 border-t border-border-subtle pt-3">
          <div className="text-caption text-text-secondary">
            {onLine ? (
              <>
                On the line: <span className="text-text-primary">"{quote.slice(0, 60)}{quote.length > 60 ? "…" : ""}"</span>{" "}
                <button type="button" className="text-accent hover:underline" onClick={props.onWholeScene}>
                  Whole scene instead
                </button>
              </>
            ) : (
              `On the whole of scene ${number ?? ""}`
            )}
          </div>
          <textarea
            aria-label="Your comment"
            rows={3}
            maxLength={MAX_COMMENT_LENGTH}
            className={`${fieldClass} resize-y`}
            placeholder="Write a comment…"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <div>
            <button type="button" className={primaryClass} disabled={busy || !text.trim()} onClick={() => void post()}>
              {busy ? "Posting…" : "Post"}
            </button>
          </div>
          {problem ? (
            <p role="alert" className="text-meta text-error">
              {problem}
            </p>
          ) : null}
        </div>
      ) : (
        <p className="text-meta text-text-secondary">This share has no scenes to comment on.</p>
      )}
    </aside>
  );
}
