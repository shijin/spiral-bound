import { z } from "zod";
import type { RemoteComment } from "./reviewApi";
import { lockPayload, unlockPayload } from "./secrets";

// A reviewer's comment, as it travels. It is locked with the same key as the
// script, so the review service stores it without being able to read it.

export type ReviewComment = {
  /** The service's id, so a comment is never pulled in twice. */
  readonly id: string;
  readonly name: string;
  readonly text: string;
  /** The scene heading id it belongs to. */
  readonly sceneId: string;
  /** The line it is about, or null for the whole scene. */
  readonly elementId: string | null;
  /** The line's words when the comment was written, to show and to notice later edits. */
  readonly quote: string;
  readonly createdAt: string;
};

export type CommentDraft = Omit<ReviewComment, "id" | "createdAt">;

const bodySchema = z.object({
  v: z.literal(1),
  name: z.string(),
  text: z.string(),
  sceneId: z.string().min(1),
  elementId: z.string().min(1).nullable(),
  quote: z.string(),
});

/** The longest comment a reviewer can post. Long enough for a real note, short enough to stay a note. */
export const MAX_COMMENT_LENGTH = 4000;
/** Long lines are cut when quoted; the quote only has to recognise the line. */
const QUOTE_LENGTH = 160;

export function lockComment(draft: CommentDraft, linkKey: string, passcode: string): Promise<string> {
  return lockPayload(
    {
      v: 1,
      name: draft.name.trim().slice(0, 60),
      text: draft.text.trim().slice(0, MAX_COMMENT_LENGTH),
      sceneId: draft.sceneId,
      elementId: draft.elementId,
      quote: draft.quote.slice(0, QUOTE_LENGTH),
    },
    linkKey,
    passcode,
  );
}

/** Unlocks what the service returned. Anything that does not unlock or read is left out. */
export async function unlockComments(
  remote: readonly RemoteComment[],
  linkKey: string,
  passcode: string,
): Promise<ReviewComment[]> {
  const out: ReviewComment[] = [];
  for (const c of remote) {
    const opened = await unlockPayload(c.body, linkKey, passcode);
    if (!opened.ok) continue;
    const body = bodySchema.safeParse(opened.value);
    if (!body.success) continue;
    const { name, text, sceneId, elementId, quote } = body.data;
    out.push({ id: c.id, name: name || "Someone", text, sceneId, elementId, quote, createdAt: c.createdAt });
  }
  return out;
}
