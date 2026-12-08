import { encodeJson, sha256Hex } from "../format/encode";
import type { RevisionIndex } from "../format/schema";
import type { ProjectContents } from "../format/write";
import { PAGE_LAYOUTS } from "../layout/pageSpec";
import { paginate } from "../layout/paginate";
import { newId } from "../model/ids";
import type { Screenplay } from "../model/screenplay";
import { err, ok, type Result } from "../result";

// Revision history. A revision is a full copy of the screenplay at one
// moment, kept inside the project file. Nothing here ever deletes one:
// you decided to keep every checkpoint, and restoring first saves the
// current script as a revision of its own.

export type Revision = RevisionIndex["revisions"][number];
export type RevisionKind = Revision["kind"];

/** How long writing goes on before an automatic checkpoint is taken. */
export const AUTO_CHECKPOINT_MS = 10 * 60 * 1000;

export async function screenplayHash(screenplay: Screenplay): Promise<string> {
  return sha256Hex(encodeJson(screenplay));
}

/** Pages by counting letters. Close enough to label a draft "about 112 pages". */
function roughPageCount(contents: ProjectContents): number {
  const layout = PAGE_LAYOUTS[contents.project.settings.pageSpec];
  return paginate(contents.screenplay.elements, layout).length;
}

export function latestRevision(contents: ProjectContents): Revision | null {
  return contents.revisionIndex.revisions.at(-1) ?? null;
}

/** Newest first, for showing in a list. */
export function listRevisions(contents: ProjectContents): Revision[] {
  return [...contents.revisionIndex.revisions].reverse();
}

type CheckpointOptions = {
  kind: RevisionKind;
  now: string;
  name?: string | null;
};

/**
 * Adds the current screenplay as a revision. An automatic or save
 * checkpoint is skipped when nothing changed since the last revision, so
 * the history is not filled with identical copies. A named draft is
 * always added, because the name is the point.
 */
export async function addCheckpoint(contents: ProjectContents, options: CheckpointOptions): Promise<ProjectContents> {
  const hash = await screenplayHash(contents.screenplay);
  const latest = latestRevision(contents);
  const named = options.kind === "named";
  if (!named && latest && latest.sha256 === hash) return contents;

  const revision: Revision = {
    id: newId(),
    createdAt: options.now,
    kind: options.kind,
    name: options.name?.trim() || null,
    parentId: latest?.id ?? null,
    pageCount: roughPageCount(contents),
    sha256: hash,
  };
  const snapshots = new Map(contents.revisionSnapshots);
  snapshots.set(revision.id, contents.screenplay);
  return {
    ...contents,
    revisionIndex: { ...contents.revisionIndex, revisions: [...contents.revisionIndex.revisions, revision] },
    revisionSnapshots: snapshots,
  };
}

/** True when enough time has passed since the last revision for an automatic one. */
export function dueForAutoCheckpoint(contents: ProjectContents, now: string): boolean {
  const latest = latestRevision(contents);
  if (!latest) return true;
  return Date.parse(now) - Date.parse(latest.createdAt) >= AUTO_CHECKPOINT_MS;
}

export type RestoreError = { readonly kind: "missing-revision" };

/**
 * Brings back an earlier screenplay. The script as it was just before is
 * kept as a "restore" revision first, so a restore can itself be undone.
 */
export async function restoreRevision(
  contents: ProjectContents,
  revisionId: string,
  now: string,
): Promise<Result<ProjectContents, RestoreError>> {
  const snapshot = contents.revisionSnapshots.get(revisionId);
  if (!snapshot) return err({ kind: "missing-revision" });
  const kept = await addCheckpoint(contents, { kind: "restore", now });
  return ok({ ...kept, screenplay: snapshot });
}

/** Gives a revision a name, or clears it with an empty name. */
export function renameRevision(contents: ProjectContents, revisionId: string, name: string): ProjectContents {
  const revisions = contents.revisionIndex.revisions.map((r) =>
    r.id === revisionId ? { ...r, name: name.trim() || null } : r,
  );
  return { ...contents, revisionIndex: { ...contents.revisionIndex, revisions } };
}

/**
 * Joins two versions of the revision history. An automatic checkpoint and a
 * named draft can be taken at the same moment from the same starting point;
 * each then holds only its own new revision, and keeping just one would lose
 * the other. A revision in both takes the incoming copy, so a rename sticks.
 */
export function mergeRevisions(
  current: Pick<ProjectContents, "revisionIndex" | "revisionSnapshots">,
  incoming: Pick<ProjectContents, "revisionIndex" | "revisionSnapshots">,
): Pick<ProjectContents, "revisionIndex" | "revisionSnapshots"> {
  const byId = new Map<string, Revision>();
  for (const r of current.revisionIndex.revisions) byId.set(r.id, r);
  for (const r of incoming.revisionIndex.revisions) byId.set(r.id, r);
  // Oldest first, as the file keeps them. The sort is stable, so equal times keep their order.
  const revisions = [...byId.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const revisionSnapshots = new Map(current.revisionSnapshots);
  for (const [id, snapshot] of incoming.revisionSnapshots) revisionSnapshots.set(id, snapshot);
  return { revisionIndex: { ...incoming.revisionIndex, revisions }, revisionSnapshots };
}
