import { useState } from "react";
import { SHARE_DAYS, type ShareDays } from "../../config/review";
import type { Screenplay } from "../../core/model/screenplay";
import type { SceneCard } from "../../editor/scenes/sceneList";
import { reviewAvailable } from "./reviewApi";
import { shareLink } from "./secrets";
import { CheckSummary } from "./CommentsPanel";
import { countsByShare, type StoredComment } from "./inbox";
import type { CommentCheck } from "./useCommentCheck";
import { isLive, shareForReview, shareMessage, shareProblem, sharesInOrder, unshare, type ShareRecord } from "./shares";

type Props = {
  shares: readonly ShareRecord[];
  onSharesChange: (change: (current: ShareRecord[]) => ShareRecord[]) => void;
  /** The script as it is right now, read only when Share is pressed. */
  screenplayNow: () => Screenplay | null;
  /** The script's scenes, or null before they are laid out. */
  cards: readonly SceneCard[] | null;
  /** The scene the cursor was last in, offered first for a one scene share. */
  currentSceneId: string | null;
  fallbackTitle: string;
  readOnly: boolean;
  /** Comments already pulled back, to count per share. */
  comments: readonly StoredComment[];
  check: CommentCheck;
};

const cardClass = "rounded-2xl border border-border-subtle bg-bg-elevated p-5 shadow-lg shadow-black/10";
const headClass = "text-micro font-bold tracking-widest text-accent uppercase";
const buttonClass =
  "inline-flex h-8 items-center rounded-lg border border-border-subtle bg-bg px-3 text-label font-medium text-text-primary transition-colors hover:border-border-strong disabled:cursor-not-allowed disabled:opacity-50";
const primaryClass =
  "inline-flex h-9 items-center rounded-lg bg-accent px-4 text-label font-semibold text-on-primary transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50";
const fieldClass =
  "w-full resize-none rounded-lg border border-border-subtle bg-bg-sunken px-2.5 py-2 text-meta text-text-primary placeholder:text-text-tertiary [field-sizing:content] focus:border-accent focus:outline-none";

function day(iso: string): string {
  return new Date(iso).toLocaleDateString([], { day: "numeric", month: "short" });
}

/** The address of this app, without any # part, for building share links. */
function appAddress(): string {
  return window.location.href.split("#")[0] ?? "";
}

const linkOf = (share: ShareRecord) => shareLink(appAddress(), share.id, share.linkKey);
const messageOf = (share: ShareRecord) => shareMessage(share, linkOf(share));

async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

// Sharing a copy of the script for comments. Nothing leaves the computer
// until Share is pressed, and only the part chosen here.
export function ReviewPanel(props: Props) {
  const [justShared, setJustShared] = useState<string | null>(null);
  const fresh = props.shares.find((s) => s.id === justShared) ?? null;
  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-5 px-7 py-6">
      <div>
        <h2 className="text-h1">Review</h2>
        <p className="mt-1 text-meta text-text-secondary">
          Share a copy of your script, or one scene, for comments from your mentor and classmates.
        </p>
      </div>
      {!reviewAvailable() ? (
        <p className="text-meta text-text-secondary">Sharing is not set up in this copy of the app.</p>
      ) : (
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
          <div className="flex flex-col gap-5">
            <NewShare {...props} onShared={setJustShared} />
            {fresh && isLive(fresh) ? <SharedNow share={fresh} /> : null}
          </div>
          <MyShares {...props} />
        </div>
      )}
    </div>
  );
}

function NewShare(props: Props & { onShared: (id: string) => void }) {
  const cards = props.cards ?? [];
  const [kind, setKind] = useState<"script" | "scene">("script");
  const [pickedScene, setPickedScene] = useState<string | null>(null);
  const [days, setDays] = useState<ShareDays>(30);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  // The scene picked here, else where the cursor was, else the first.
  const sceneId =
    [pickedScene, props.currentSceneId, cards[0]?.id ?? null].find((id) => id && cards.some((c) => c.id === id)) ?? null;

  const share = async () => {
    const screenplay = props.screenplayNow();
    if (!screenplay) return;
    if (kind === "scene" && !sceneId) return;
    setBusy(true);
    setProblem(null);
    const result = await shareForReview({
      screenplay,
      scope: kind === "scene" && sceneId ? { kind: "scene", sceneId } : { kind: "script" },
      days,
      note,
      fallbackTitle: props.fallbackTitle,
    });
    setBusy(false);
    if (!result.ok) {
      setProblem(shareProblem(result.error));
      return;
    }
    props.onSharesChange((current) => [result.value, ...current]);
    props.onShared(result.value.id);
    setNote("");
  };

  return (
    <section aria-label="New share" className={cardClass}>
      <h3 className={headClass}>New share</h3>
      {/* min-w-0: a fieldset otherwise grows to fit its widest option, and a long scene heading pushed it out of the card. */}
      <fieldset className="mt-3 flex min-w-0 flex-col gap-1.5">
        <legend className="mb-1.5 text-caption text-text-secondary">What to share</legend>
        <label className="flex items-center gap-2 rounded-lg border border-border-subtle px-3 py-2 text-meta has-checked:border-accent has-checked:bg-accent-subtle">
          <input type="radio" name="share-kind" checked={kind === "script"} onChange={() => setKind("script")} className="accent-(--color-accent)" />
          Whole script as it is now
        </label>
        <label className="flex items-center gap-2 rounded-lg border border-border-subtle px-3 py-2 text-meta has-checked:border-accent has-checked:bg-accent-subtle">
          <input
            type="radio"
            name="share-kind"
            checked={kind === "scene"}
            disabled={cards.length === 0}
            onChange={() => setKind("scene")}
            className="accent-(--color-accent)"
          />
          One scene
        </label>
        {kind === "scene" ? (
          <select
            aria-label="Scene to share"
            className="mt-1 w-full min-w-0 truncate rounded-lg border border-border-subtle bg-bg-sunken px-2 py-1.5 text-meta text-text-primary"
            value={sceneId ?? ""}
            onChange={(e) => setPickedScene(e.target.value)}
          >
            {cards.map((c) => (
              <option key={c.id} value={c.id}>
                {c.number}. {c.heading}
              </option>
            ))}
          </select>
        ) : null}
      </fieldset>

      <div className="mt-4 text-caption text-text-secondary" id="share-days">
        Delete it after
      </div>
      <div role="radiogroup" aria-labelledby="share-days" className="mt-1.5 inline-flex gap-0.5 rounded-lg border border-border-subtle bg-bg-sunken p-0.5">
        {SHARE_DAYS.map((d) => (
          <button
            key={d}
            type="button"
            role="radio"
            aria-checked={days === d}
            onClick={() => setDays(d)}
            className={
              "rounded-md px-3 py-1 text-label transition-colors " +
              (days === d ? "bg-bg-elevated text-text-primary shadow-sm" : "text-text-secondary hover:text-text-primary")
            }
          >
            {d} days
          </button>
        ))}
      </div>

      <label className="mt-4 flex flex-col gap-1.5 text-caption text-text-secondary">
        A note for reviewers (optional)
        <textarea
          rows={2}
          className={fieldClass}
          placeholder="For example: reading this Thursday. Is the jetty scene too long?"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </label>

      <div className="mt-4">
        <button type="button" className={primaryClass} disabled={busy || props.readOnly} onClick={() => void share()}>
          {busy ? "Sharing…" : "Share for review"}
        </button>
      </div>
      {problem ? (
        <p role="alert" className="mt-3 text-meta text-error">
          {problem}
        </p>
      ) : null}
      <p className="mt-3 text-caption leading-relaxed text-text-secondary">
        Only this copy is uploaded, and only when you press Share. It is locked before it leaves, so the review service
        cannot read it. Your script stays on this computer.
      </p>
    </section>
  );
}

function SharedNow({ share }: { share: ShareRecord }) {
  const [copied, setCopied] = useState<"link" | "both" | "failed" | null>(null);
  const doCopy = async (what: "link" | "both") => setCopied((await copy(what === "link" ? linkOf(share) : messageOf(share))) ? what : "failed");
  return (
    <section aria-label="Shared" className={`${cardClass} border-accent`}>
      <h3 className={headClass}>Shared. Send both to your reviewers</h3>
      <div className="mt-3 text-caption text-text-secondary">Link</div>
      <div className="mt-1 flex items-center gap-2">
        <input
          readOnly
          aria-label="Share link"
          data-testid="share-link"
          className="min-w-0 flex-1 rounded-lg border border-border-subtle bg-bg-sunken px-2.5 py-1.5 font-mono text-caption text-text-primary"
          value={linkOf(share)}
          onFocus={(e) => e.currentTarget.select()}
        />
        <button type="button" className={buttonClass} onClick={() => void doCopy("link")}>
          {copied === "link" ? "Copied" : "Copy"}
        </button>
      </div>
      <div className="mt-3 text-caption text-text-secondary">Passcode</div>
      <div className="mt-1 flex items-center gap-2">
        <span data-testid="share-passcode" className="font-mono text-h1 font-bold tracking-[0.3em] text-accent">
          {share.passcode.slice(0, 3)} {share.passcode.slice(3)}
        </span>
        <span className="flex-1" />
        <button type="button" className={buttonClass} onClick={() => void doCopy("both")}>
          {copied === "both" ? "Copied" : "Copy both"}
        </button>
      </div>
      {copied === "failed" ? (
        <p className="mt-2 text-caption text-text-secondary">Could not copy. Select the link and copy it by hand.</p>
      ) : null}
      <p className="mt-3 text-caption text-text-secondary">Anyone with both the link and the passcode can read it and comment.</p>
    </section>
  );
}

function MyShares(props: Props) {
  const ordered = sharesInOrder(props.shares);
  const anyLive = props.shares.some((s) => isLive(s));
  return (
    <section aria-label="My shares" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <h3 className={headClass}>My shares</h3>
        <span className="flex-1" />
        <CheckSummary check={props.check} />
        <button type="button" className={primaryClass} disabled={!anyLive || props.check.checking} onClick={props.check.run}>
          {props.check.checking ? "Checking…" : "Check for comments"}
        </button>
      </div>
      {ordered.length === 0 ? (
        <p className="text-meta text-text-secondary">Nothing shared yet.</p>
      ) : (
        ordered.map((s) => <ShareRow key={s.id} share={s} {...props} />)
      )}
    </section>
  );
}

function ShareRow({ share, onSharesChange, readOnly, comments }: Props & { share: ShareRecord }) {
  const counts = countsByShare(comments).get(share.id);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const live = isLive(share);

  const remove = async () => {
    setBusy(true);
    setProblem(null);
    const result = await unshare(share);
    setBusy(false);
    setConfirming(false);
    if (!result.ok) {
      setProblem(shareProblem(result.error));
      return;
    }
    onSharesChange((current) => current.map((s) => (s.id === share.id ? result.value : s)));
  };

  return (
    <div data-testid="share" className={`${cardClass} py-4 ${live ? "" : "opacity-55"}`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-body font-semibold">{share.label}</span>
        {counts ? (
          <span data-testid="share-comments" className="rounded-full bg-accent-subtle px-2 py-0.5 text-micro font-semibold text-accent">
            {counts.all} {counts.all === 1 ? "comment" : "comments"}
            {counts.open > 0 ? `, ${counts.open} open` : ""}
          </span>
        ) : null}
        <span className="flex-1" />
        {live ? (
          <>
            <button
              type="button"
              className={buttonClass}
              onClick={() => void copy(messageOf(share)).then((done) => setCopied(done))}
            >
              {copied ? "Copied" : "Copy link and passcode"}
            </button>
            {confirming ? (
              <>
                <button type="button" className={`${buttonClass} border-error text-error`} disabled={busy || readOnly} onClick={() => void remove()}>
                  {busy ? "Deleting…" : "Delete for good"}
                </button>
                <button type="button" className={buttonClass} onClick={() => setConfirming(false)}>
                  Keep
                </button>
              </>
            ) : (
              <button type="button" className={buttonClass} disabled={readOnly} onClick={() => setConfirming(true)}>
                Delete now
              </button>
            )}
          </>
        ) : (
          <span className="text-caption text-text-tertiary">{share.deletedAt ? "Deleted" : "Expired"}</span>
        )}
      </div>
      <div className="mt-1 text-caption text-text-secondary">
        {live
          ? `Shared ${day(share.createdAt)} · deletes ${day(share.expiresAt)} · passcode ${share.passcode}`
          : `Shared ${day(share.createdAt)}. Comments you pulled in stay in your script.`}
      </div>
      {share.note ? <div className="mt-1 text-caption text-text-tertiary">Note: {share.note}</div> : null}
      {problem ? (
        <p role="alert" className="mt-2 text-caption text-error">
          {problem}
        </p>
      ) : null}
    </div>
  );
}
