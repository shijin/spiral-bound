import { strFromU8, unzipSync, type Unzipped } from "fflate";
import { FILE_MIME_TYPE } from "../../config/product";
import { newId } from "../model/ids";
import type { Screenplay, ScreenplayElement } from "../model/screenplay";
import { err, ok, type Result } from "../result";
import { sha256Hex } from "./encode";
import {
  CURRENT_FORMAT_VERSION,
  parseManifest,
  parseProject,
  parseRevisionIndex,
  parseScreenplay,
  type Manifest,
  type RevisionIndex,
} from "./schema";
import { revisionPath, type ProjectContents } from "./write";

export type ReadSuccess = {
  readonly contents: ProjectContents;
  readonly manifest: Manifest;
  /** Plain sentences describing anything that was damaged or repaired. */
  readonly problems: readonly string[];
  /** Set when the current screenplay was damaged and a revision was opened instead. */
  readonly recoveredFromRevisionId: string | null;
};

export type ReadFailure =
  | { readonly kind: "not-a-project" }
  | { readonly kind: "newer-version"; readonly formatVersion: number }
  | { readonly kind: "corrupt"; readonly reason: string };

const KNOWN_ENTRIES = new Set(["mimetype", "manifest.json", "project.json", "screenplay.json", "revisions/index.json"]);

export async function readProjectFile(bytes: Uint8Array): Promise<Result<ReadSuccess, ReadFailure>> {
  let files: Unzipped;
  try {
    files = unzipSync(bytes);
  } catch {
    return err({ kind: "corrupt", reason: "The file is not a readable zip archive." });
  }

  const mimetype = files["mimetype"];
  if (!mimetype || strFromU8(mimetype).trim() !== FILE_MIME_TYPE) return err({ kind: "not-a-project" });

  const rawManifest = parseJson(files["manifest.json"]);
  if (rawManifest === undefined) {
    return err({ kind: "corrupt", reason: "The manifest is missing or unreadable." });
  }
  // Checked before full validation: a newer app may have changed the manifest
  // shape, and the right message then is "update the app", not "file damaged".
  const version = formatVersionOf(rawManifest);
  if (version !== null && version > CURRENT_FORMAT_VERSION) {
    return err({ kind: "newer-version", formatVersion: version });
  }
  const manifestResult = parseManifest(rawManifest);
  if (!manifestResult.ok) {
    return err({ kind: "corrupt", reason: `The manifest is invalid: ${manifestResult.error.issues.join("; ")}` });
  }
  const manifest = manifestResult.value;

  const problems: string[] = [];
  const intact = new Set<string>();
  for (const [path, info] of Object.entries(manifest.entries)) {
    const entryBytes = files[path];
    if (!entryBytes) {
      problems.push(`${path} is missing.`);
      continue;
    }
    const sum = await sha256Hex(new Uint8Array(entryBytes));
    if (entryBytes.length === info.bytes && sum === info.sha256) intact.add(path);
    else problems.push(`${path} does not match its checksum.`);
  }
  const readIntact = (path: string): unknown => (intact.has(path) ? parseJson(files[path]) : undefined);

  const project = parseProject(readIntact("project.json"));
  if (!project.ok) return err({ kind: "corrupt", reason: "The project settings are damaged." });

  let revisionIndex: RevisionIndex = { revisions: [] };
  const indexResult = parseRevisionIndex(readIntact("revisions/index.json"));
  if (indexResult.ok) revisionIndex = indexResult.value;
  else problems.push("The draft history list is damaged, so earlier drafts are not listed.");

  const revisionSnapshots = new Map<string, Screenplay>();
  for (const revision of revisionIndex.revisions) {
    const snapshot = parseScreenplay(readIntact(revisionPath(revision.id)));
    if (snapshot.ok) revisionSnapshots.set(revision.id, snapshot.value);
    else problems.push(`The draft from ${revision.createdAt} is damaged and cannot be opened.`);
  }

  const otherEntries = new Map<string, unknown>();
  let screenplay: Screenplay;
  let recoveredFromRevisionId: string | null = null;
  const current = parseScreenplay(readIntact("screenplay.json"));
  if (current.ok) {
    screenplay = current.value;
  } else {
    const fallback = [...revisionIndex.revisions].reverse().find((r) => revisionSnapshots.has(r.id));
    const snapshot = fallback ? revisionSnapshots.get(fallback.id) : undefined;
    if (!fallback || !snapshot) {
      return err({ kind: "corrupt", reason: "The screenplay is damaged and no earlier draft could be opened." });
    }
    screenplay = snapshot;
    recoveredFromRevisionId = fallback.id;
    problems.push("The current screenplay was damaged. The most recent intact draft was opened instead.");
    // Kept aside rather than discarded, in case the writer needs lines from it.
    const damaged = parseJson(files["screenplay.json"]);
    if (damaged !== undefined) otherEntries.set("recovered/screenplay-damaged.json", damaged);
  }

  const deduped = giveDuplicatesNewIds(screenplay);
  if (deduped.changed > 0) {
    problems.push(`${deduped.changed} element(s) had a duplicated ID and were given a new one.`);
  }

  for (const path of Object.keys(files)) {
    if (KNOWN_ENTRIES.has(path)) continue;
    const loadedSnapshotId = path.startsWith("revisions/r-") ? path.slice("revisions/r-".length, -".json".length) : null;
    if (loadedSnapshotId !== null && revisionSnapshots.has(loadedSnapshotId)) continue;
    const value = parseJson(files[path]);
    if (value !== undefined) otherEntries.set(path, value);
  }

  return ok({
    contents: { project: project.value, screenplay: deduped.screenplay, revisionIndex, revisionSnapshots, otherEntries },
    manifest,
    problems,
    recoveredFromRevisionId,
  });
}

function parseJson(bytes: Uint8Array | undefined): unknown {
  if (!bytes) return undefined;
  try {
    return JSON.parse(strFromU8(bytes)) as unknown;
  } catch {
    return undefined;
  }
}

function formatVersionOf(manifest: unknown): number | null {
  if (typeof manifest !== "object" || manifest === null) return null;
  const version = (manifest as { formatVersion?: unknown }).formatVersion;
  return typeof version === "number" ? version : null;
}

// Copy and paste bugs can leave two elements sharing an ID, which would attach
// notes and comments to the wrong line. The second copy gets a fresh ID.
function giveDuplicatesNewIds(screenplay: Screenplay): { screenplay: Screenplay; changed: number } {
  const seen = new Set<string>();
  let changed = 0;
  const elements = screenplay.elements.map((element): ScreenplayElement => {
    if (!seen.has(element.id)) {
      seen.add(element.id);
      return element;
    }
    changed += 1;
    return { ...element, id: newId() };
  });
  return { screenplay: { ...screenplay, elements }, changed };
}