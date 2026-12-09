import { z } from "zod";
import { readCollection, writeCollection } from "../../core/format/collection";
import { newId } from "../../core/model/ids";
import type { Note } from "../notebook/notes";
import { unlockComments, type ReviewComment } from "./comments";
import { listComments } from "./reviewApi";
import { isLive, shareProblem, type ShareRecord } from "./shares";

// Comments the writer pulled back from their shares. They are kept in the
// project file, so they stay after a share is deleted or expires, and can be
// resolved like margin notes.

export const REVIEW_COMMENTS_ENTRY = "review/comments.json";

export type StoredComment = ReviewComment & {
  readonly shareId: string;
  /** When the writer marked it dealt with, or null while it is open. */
  readonly resolvedAt: string | null;
};

const storedSchema = z.looseObject({
  id: z.string().min(1),
  shareId: z.string().min(1),
  name: z.string(),
  text: z.string(),
  sceneId: z.string().min(1),
  elementId: z.string().nullable(),
  quote: z.string(),
  createdAt: z.string(),
  resolvedAt: z.string().nullable().default(null),
});

export function readReviewComments(entries: ReadonlyMap<string, unknown>): StoredComment[] {
  return readCollection(entries, REVIEW_COMMENTS_ENTRY, storedSchema).items;
}

export function writeReviewComments(entries: ReadonlyMap<string, unknown>, items: readonly StoredComment[]): Map<string, unknown> {
  return writeCollection(entries, REVIEW_COMMENTS_ENTRY, storedSchema, items);
}

/** Adds comments not seen before. A comment already kept is never changed, so resolving sticks. */
export function mergeComments(
  existing: readonly StoredComment[],
  shareId: string,
  incoming: readonly ReviewComment[],
): { next: StoredComment[]; added: number } {
  const seen = new Set(existing.map((c) => `${c.shareId}/${c.id}`));
  const fresh = incoming
    .filter((c) => !seen.has(`${shareId}/${c.id}`))
    .map((c): StoredComment => ({ ...c, shareId, resolvedAt: null }));
  return { next: [...existing, ...fresh], added: fresh.length };
}

export type CheckResult = {
  readonly comments: StoredComment[];
  /** Shares the service no longer has, marked deleted. */
  readonly gone: ReadonlySet<string>;
  readonly added: number;
  /** One plain sentence per share that could not be checked. */
  readonly problems: readonly string[];
};

/** Asks the service for comments on every live share, one share at a time. */
export async function checkForComments(
  shares: readonly ShareRecord[],
  existing: readonly StoredComment[],
  now = new Date(),
): Promise<CheckResult> {
  let comments = [...existing];
  let added = 0;
  const gone = new Set<string>();
  const problems: string[] = [];
  for (const share of shares.filter((s) => isLive(s, now))) {
    const listed = await listComments(share.id, { ownerToken: share.ownerToken });
    if (!listed.ok) {
      if (listed.error === "gone") gone.add(share.id);
      else problems.push(`${share.label}: ${shareProblem(listed.error)}`);
      // Offline means every other share will fail the same way.
      if (listed.error === "offline") break;
      continue;
    }
    const opened = await unlockComments(listed.value, share.linkKey, share.passcode);
    const merged = mergeComments(comments, share.id, opened);
    comments = merged.next;
    added += merged.added;
  }
  return { comments, gone, added, problems };
}

export function setResolved(comments: readonly StoredComment[], id: string, shareId: string, resolved: boolean, now: string): StoredComment[] {
  return comments.map((c) => (c.id === id && c.shareId === shareId ? { ...c, resolvedAt: resolved ? now : null } : c));
}

/** Whether the line a comment is about still reads as it did. */
export type LineState = "scene" | "same" | "changed" | "removed";

export function lineState(comment: ReviewComment, textOf: (elementId: string) => string | undefined): LineState {
  if (!comment.elementId) return "scene";
  const now = textOf(comment.elementId);
  if (now === undefined) return "removed";
  // The quote may have been cut short, so a line that still starts with it counts as the same.
  return now.startsWith(comment.quote) ? "same" : "changed";
}

/** A notebook note made from a comment, about its scene. */
export function noteFromComment(comment: StoredComment, now: string): Note {
  const quoted = comment.elementId && comment.quote ? `On "${comment.quote}"\n\n` : "";
  return {
    id: newId(),
    title: `Review from ${comment.name}`,
    body: `${quoted}${comment.text}`,
    kind: "learning",
    about: { kind: "scene", id: comment.sceneId },
    createdAt: now,
    updatedAt: now,
  };
}

/** Open comments per share, for My shares. */
export function countsByShare(comments: readonly StoredComment[]): Map<string, { all: number; open: number }> {
  const out = new Map<string, { all: number; open: number }>();
  for (const c of comments) {
    const n = out.get(c.shareId) ?? { all: 0, open: 0 };
    out.set(c.shareId, { all: n.all + 1, open: n.open + (c.resolvedAt ? 0 : 1) });
  }
  return out;
}
