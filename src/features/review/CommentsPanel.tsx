import { useEffect, useRef, useState } from "react";
import type { SceneCard } from "../../editor/scenes/sceneList";
import { CloseIcon } from "../../ui/icons";
import { lineState, type StoredComment } from "./inbox";
import type { CommentCheck } from "./useCommentCheck";

type Props = {
  /** The scene the cursor is in. */
  scene: SceneCard | null;
  cards: readonly SceneCard[];
  comments: readonly StoredComment[];
  /** A line's text as it is now, or undefined if it is gone. */
  textOf: (elementId: string) => string | undefined;
  check: CommentCheck;
  readOnly: boolean;
  onResolve: (comment: StoredComment, resolved: boolean) => void;
  onSaveToNotebook: (comment: StoredComment) => void;
  onGoToScene: (sceneId: string) => void;
  onClose: () => void;
  leaving?: boolean;
  /** Set when the writer pressed a line's comment count on the page. The count lets the same line be asked for twice. */
  focusLine?: { elementId: string; count: number } | null;
};

const smallButton =
  "inline-flex h-7 items-center rounded-lg border border-border-subtle bg-bg px-2.5 text-caption font-medium text-text-primary transition-colors hover:border-border-strong disabled:cursor-not-allowed disabled:opacity-50";

function when(iso: string): string {
  return new Date(iso).toLocaleString([], { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

// Review comments beside the page, for the scene being written. Each one is
// a note from a reader to weigh, resolve or keep; none of them changes the script.
export function CommentsPanel(props: Props) {
  const [mode, setMode] = useState<"open" | "resolved" | "all">("open");
  // A press on a line's count shows the open comments, whichever tab was showing.
  const [seenFocus, setSeenFocus] = useState(props.focusLine?.count ?? 0);
  if (props.focusLine && props.focusLine.count !== seenFocus) {
    setSeenFocus(props.focusLine.count);
    setMode("open");
  }
  const inScene = props.scene ? props.comments.filter((c) => c.sceneId === props.scene!.id) : [];
  const open = inScene.filter((c) => !c.resolvedAt);
  const resolved = inScene.filter((c) => c.resolvedAt);
  const allOpen = props.comments.filter((c) => !c.resolvedAt);
  const shown = mode === "open" ? open : mode === "resolved" ? resolved : allOpen;
  const cardOf = (id: string) => props.cards.find((c) => c.id === id);
  const { check } = props;

  return (
    <aside
      role="complementary"
      aria-label="Review comments"
      className={
        "flex w-[25rem] shrink-0 flex-col border-l border-border-subtle bg-bg shadow-[-16px_0_40px_-20px_rgb(0_0_0/0.35)] " +
        (props.leaving ? "pointer-events-none animate-drawer-out" : "animate-drawer-in")
      }
    >
      <div className="border-b border-border-subtle px-4 pt-3.5 pb-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-micro font-bold tracking-widest text-accent uppercase">
              Review comments{props.scene && mode !== "all" ? ` · Scene ${props.scene.number}` : ""}
            </p>
            <h2 className="mt-1 truncate text-h4">
              {mode === "all" ? "Open in the whole script" : props.scene ? props.scene.heading : "No scene yet"}
            </h2>
          </div>
          <button type="button" aria-label="Close review comments" className="rounded-md p-1 text-text-secondary hover:bg-bg-sunken" onClick={props.onClose}>
            <CloseIcon />
          </button>
        </div>
        <div role="tablist" className="mt-2.5 inline-flex gap-0.5 rounded-lg border border-border-subtle bg-bg-sunken p-0.5">
          {(
            [
              ["open", `Open ${open.length}`],
              ["resolved", `Resolved ${resolved.length}`],
              ["all", `All scenes ${allOpen.length}`],
            ] as const
          ).map(([m, label]) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={mode === m}
              onClick={() => setMode(m)}
              className={"rounded-md px-2.5 py-1 text-caption " + (mode === m ? "bg-bg-elevated text-text-primary shadow-sm" : "text-text-secondary hover:text-text-primary")}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto p-3">
        <div className="flex items-center gap-2">
          <button type="button" className={smallButton} disabled={check.checking} onClick={check.run}>
            {check.checking ? "Checking…" : "Check for comments"}
          </button>
          <CheckSummary check={check} />
        </div>
        {shown.length === 0 ? (
          <p className="px-1 text-meta text-text-secondary">
            {props.comments.length === 0
              ? "No review comments yet. Share from the Review page, then press Check for comments after your reviewers have read it."
              : mode === "resolved"
                ? "Nothing resolved in this scene."
                : "No open comments here."}
          </p>
        ) : (
          <ul className="flex flex-col gap-2.5">
            {shown.map((c) => (
              <CommentCard
                key={`${c.shareId}/${c.id}`}
                comment={c}
                state={lineState(c, props.textOf)}
                sceneLabel={mode === "all" ? (cardOf(c.sceneId) ? `Scene ${cardOf(c.sceneId)!.number}` : "A removed scene") : null}
                {...props}
              />
            ))}
          </ul>
        )}
      </div>
    </aside>
  );
}

export function CheckSummary({ check }: { check: CommentCheck }) {
  if (!check.last) return null;
  const { added, problems } = check.last;
  return (
    <span role="status" className="min-w-0 text-caption text-text-tertiary">
      {problems.length > 0 ? problems[0] : added === 0 ? "No new comments." : `${added} new ${added === 1 ? "comment" : "comments"}.`}
    </span>
  );
}

function CommentCard(props: Props & { comment: StoredComment; state: ReturnType<typeof lineState>; sceneLabel: string | null }) {
  const { comment: c, state } = props;
  const [saved, setSaved] = useState(false);
  const focused = !c.resolvedAt && c.elementId !== null && props.focusLine?.elementId === c.elementId;
  const focusCount = focused ? props.focusLine?.count : undefined;
  const card = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (focusCount !== undefined) card.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [focusCount]);
  const about =
    state === "scene"
      ? "whole scene"
      : `on "${c.quote.slice(0, 40)}${c.quote.length > 40 ? "…" : ""}"${state === "changed" ? " · line changed" : state === "removed" ? " · line removed" : ""}`;
  return (
    <li
      ref={card}
      data-testid="review-comment"
      data-focused={focused ? "true" : undefined}
      className={
        "rounded-xl border bg-bg-elevated p-3 transition-colors " +
        (focused ? "border-accent ring-1 ring-accent " : "border-border-subtle ") +
        (c.resolvedAt ? "opacity-55" : "")
      }
    >
      <div className="flex items-baseline gap-2">
        <span className="text-label font-semibold">{c.name}</span>
        <span className="truncate text-micro text-text-tertiary">
          {props.sceneLabel ? `${props.sceneLabel} · ` : ""}
          {about} · {when(c.createdAt)}
        </span>
      </div>
      <p className="mt-1 text-meta whitespace-pre-wrap text-text-primary">{c.text}</p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {props.sceneLabel ? (
          <button type="button" className={smallButton} onClick={() => props.onGoToScene(c.sceneId)}>
            Go to scene
          </button>
        ) : null}
        <button type="button" className={smallButton} disabled={props.readOnly} onClick={() => props.onResolve(c, !c.resolvedAt)}>
          {c.resolvedAt ? "Reopen" : "Resolve"}
        </button>
        <button
          type="button"
          className={smallButton}
          disabled={props.readOnly || saved}
          onClick={() => {
            props.onSaveToNotebook(c);
            setSaved(true);
          }}
        >
          {saved ? "Saved to Notebook" : "Save to Notebook"}
        </button>
      </div>
    </li>
  );
}
