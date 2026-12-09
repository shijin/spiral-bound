import { z } from "zod";
import { readCollection, writeCollection } from "../../core/format/collection";
import { deriveScenes, elementText, type Screenplay, type ScreenplayElement } from "../../core/model/screenplay";
import type { ShareDays } from "../../config/review";
import { listScenes } from "../../editor/scenes/sceneList";
import { err, ok, type Result } from "../../core/result";
import { createShare, deleteShare, type ReviewError } from "./reviewApi";
import { lockPayload, newShareSecrets } from "./secrets";

// The writer's own record of what they shared. It lives in the project file,
// so "Copy link" and "Delete now" still work after the browser is cleared or
// the project is opened on another computer.

export const SHARES_ENTRY = "review/shares.json";

export type ShareScope = { readonly kind: "script" } | { readonly kind: "scene"; readonly sceneId: string };

export type ShareRecord = {
  /** The service's id for this share. */
  readonly id: string;
  readonly kind: "script" | "scene";
  readonly sceneId: string | null;
  /** What the writer sees in My shares, such as "Scene 23 · EXT. JETTY - NIGHT". */
  readonly label: string;
  readonly note: string;
  readonly linkKey: string;
  readonly passcode: string;
  readonly ownerToken: string;
  readonly createdAt: string;
  readonly expiresAt: string;
  /** Set once the writer deleted it, or it was found gone. Kept so the list explains itself. */
  readonly deletedAt: string | null;
};

const shareSchema = z.looseObject({
  id: z.string().min(1),
  kind: z.enum(["script", "scene"]),
  sceneId: z.string().nullable().default(null),
  label: z.string(),
  note: z.string().default(""),
  linkKey: z.string().min(1),
  passcode: z.string().min(1),
  ownerToken: z.string().min(1),
  createdAt: z.string(),
  expiresAt: z.string(),
  deletedAt: z.string().nullable().default(null),
});

export function readShares(entries: ReadonlyMap<string, unknown>): ShareRecord[] {
  return readCollection(entries, SHARES_ENTRY, shareSchema).items;
}

export function writeShares(entries: ReadonlyMap<string, unknown>, items: readonly ShareRecord[]): Map<string, unknown> {
  return writeCollection(entries, SHARES_ENTRY, shareSchema, items);
}

/** True while a share can still be opened by reviewers. */
export function isLive(share: ShareRecord, now = new Date()): boolean {
  return share.deletedAt === null && new Date(share.expiresAt).getTime() > now.getTime();
}

/** Newest first, live ones before deleted or expired ones. */
export function sharesInOrder(shares: readonly ShareRecord[], now = new Date()): ShareRecord[] {
  return [...shares].sort((a, b) => {
    const live = Number(isLive(b, now)) - Number(isLive(a, now));
    return live !== 0 ? live : b.createdAt.localeCompare(a.createdAt);
  });
}

// What a reviewer receives. Only the script text and what is needed to show
// it: no Scene Lab answers, notes, characters or drafts ever go in here.
export type SharedSnapshot = {
  readonly v: 1;
  readonly kind: "script" | "scene";
  readonly title: string;
  readonly writer: string;
  readonly note: string;
  /** Scene numbers as the writer sees them, by scene heading id. */
  readonly sceneNumbers: Readonly<Record<string, string>>;
  readonly elements: readonly ScreenplayElement[];
};

export function buildSnapshot(
  screenplay: Screenplay,
  scope: ShareScope,
  note: string,
  fallbackTitle: string,
): Result<SharedSnapshot, "no-scene"> {
  const all = screenplay.elements;
  let elements: readonly ScreenplayElement[] = all;
  if (scope.kind === "scene") {
    const span = deriveScenes(all).find((s) => s.id === scope.sceneId);
    if (!span) return err("no-scene");
    elements = all.slice(span.startIndex, span.endIndex);
  }
  const cards = listScenes(all.map((e) => ({ id: e.id, type: e.type, sceneNumber: e.sceneNumber ?? null, text: elementText(e) })));
  const shown = new Set(elements.map((e) => e.id));
  const sceneNumbers = Object.fromEntries(cards.filter((c) => shown.has(c.id)).map((c) => [c.id, c.number]));
  return ok({
    v: 1,
    kind: scope.kind,
    title: screenplay.titlePage.title?.trim() || fallbackTitle,
    writer: screenplay.titlePage.authors.filter((a) => a.trim()).join(", "),
    note: note.trim(),
    sceneNumbers,
    elements,
  });
}

export function labelFor(screenplay: Screenplay, scope: ShareScope, draftLabel?: string): string {
  if (scope.kind === "script") return ["Whole script", draftLabel?.trim()].filter(Boolean).join(" · ");
  const all = screenplay.elements;
  const card = listScenes(all.map((e) => ({ id: e.id, type: e.type, sceneNumber: e.sceneNumber ?? null, text: elementText(e) })))
    .find((c) => c.id === scope.sceneId);
  return card ? `Scene ${card.number} · ${card.heading}` : "One scene";
}

export type ShareFailure = ReviewError | "no-scene";

/** Locks the chosen part of the script, uploads it, and returns the record to keep. */
export async function shareForReview(input: {
  screenplay: Screenplay;
  scope: ShareScope;
  days: ShareDays;
  note: string;
  fallbackTitle: string;
  now?: Date;
}): Promise<Result<ShareRecord, ShareFailure>> {
  const snapshot = buildSnapshot(input.screenplay, input.scope, input.note, input.fallbackTitle);
  if (!snapshot.ok) return snapshot;
  const secrets = newShareSecrets();
  const payload = await lockPayload(snapshot.value, secrets.linkKey, secrets.passcode);
  const created = await createShare({ passcode: secrets.passcode, ownerToken: secrets.ownerToken, payload, days: input.days });
  if (!created.ok) return created;
  return ok({
    id: created.value.id,
    kind: input.scope.kind,
    sceneId: input.scope.kind === "scene" ? input.scope.sceneId : null,
    label: labelFor(input.screenplay, input.scope, input.screenplay.titlePage.draftLabel),
    note: input.note.trim(),
    ...secrets,
    createdAt: (input.now ?? new Date()).toISOString(),
    expiresAt: created.value.expiresAt,
    deletedAt: null,
  });
}

/** Deletes on the service, then marks the record. A share already gone counts as deleted. */
export async function unshare(share: ShareRecord, now = new Date()): Promise<Result<ShareRecord, ReviewError>> {
  const result = await deleteShare(share.id, share.ownerToken);
  if (!result.ok && result.error !== "gone") return result;
  return ok({ ...share, deletedAt: now.toISOString() });
}

/** What the writer pastes into a chat: the link, then the passcode on its own line. */
export function shareMessage(share: ShareRecord, link: string): string {
  return `Please review "${share.label}":\n${link}\nPasscode: ${share.passcode}`;
}

/** Plain words for each way sharing can fail. */
export function shareProblem(error: ShareFailure): string {
  switch (error) {
    case "offline":
      return "Could not reach the review service. Check your internet connection and try again.";
    case "not-set-up":
      return "Sharing is not set up in this copy of the app.";
    case "too-large":
      return "This script is too large to share in one piece. Try sharing a scene.";
    case "no-scene":
      return "That scene is no longer in the script.";
    case "no-access":
      return "The review service did not accept this. Try again.";
    case "gone":
      return "This share has already been deleted or has expired.";
    case "server":
      return "The review service had a problem. Try again in a minute.";
  }
}
