import { useState } from "react";
import { checkForComments, type StoredComment } from "./inbox";
import type { ShareRecord } from "./shares";

export type CommentCheck = {
  readonly checking: boolean;
  /** What the last check found, for a short line under the button. */
  readonly last: { readonly added: number; readonly problems: readonly string[]; readonly at: string } | null;
  readonly run: () => void;
};

// "Check for comments", shared by the Review page and the comments panel.
// It only runs when the writer presses it: nothing checks on its own.
export function useCommentCheck(props: {
  shares: readonly ShareRecord[];
  comments: readonly StoredComment[];
  updateShares: (change: (current: ShareRecord[]) => ShareRecord[]) => void;
  updateComments: (change: (current: StoredComment[]) => StoredComment[]) => void;
}): CommentCheck {
  const [checking, setChecking] = useState(false);
  const [last, setLast] = useState<CommentCheck["last"]>(null);

  const run = async () => {
    setChecking(true);
    const before = new Set(props.comments.map((c) => `${c.shareId}/${c.id}`));
    const result = await checkForComments(props.shares, props.comments);
    // Only what is new is added to the list as it is now, so a comment
    // resolved while the check was running stays resolved.
    const fresh = result.comments.filter((c) => !before.has(`${c.shareId}/${c.id}`));
    if (fresh.length > 0) {
      props.updateComments((current) => {
        const kept = new Set(current.map((c) => `${c.shareId}/${c.id}`));
        return [...current, ...fresh.filter((c) => !kept.has(`${c.shareId}/${c.id}`))];
      });
    }
    if (result.gone.size > 0) {
      const now = new Date().toISOString();
      props.updateShares((current) => current.map((s) => (result.gone.has(s.id) && !s.deletedAt ? { ...s, deletedAt: now } : s)));
    }
    setLast({ added: result.added, problems: result.problems, at: new Date().toISOString() });
    setChecking(false);
  };

  return { checking, last, run: () => void run() };
}
