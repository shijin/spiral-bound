import { zipSync, type Zippable } from "fflate";
import { FILE_MIME_TYPE, PRODUCT_NAME } from "../../config/product";
import type { Project } from "../model/project";
import type { Screenplay } from "../model/screenplay";
import { encodeJson, sha256Hex } from "./encode";
import { CURRENT_FORMAT_VERSION, type Manifest, type RevisionIndex } from "./schema";

export type AppInfo = { readonly app: string; readonly appVersion: string };

export type ProjectContents = {
  readonly project: Project;
  readonly screenplay: Screenplay;
  readonly revisionIndex: RevisionIndex;
  /** The full screenplay snapshot for each revision ID. */
  readonly revisionSnapshots: ReadonlyMap<string, Screenplay>;
  /** Entries this version does not use yet, written back unchanged so nothing is lost. */
  readonly otherEntries: ReadonlyMap<string, unknown>;
};

export type WriteOptions = {
  readonly savedAt: string;
  readonly appVersion: string;
  /** Carried over from the file's first save, never replaced. */
  readonly createdBy: AppInfo;
};

export function revisionPath(revisionId: string): string {
  return `revisions/r-${revisionId}.json`;
}

export async function writeProjectFile(
  contents: ProjectContents,
  options: WriteOptions,
): Promise<Uint8Array> {
  const entries = new Map<string, Uint8Array<ArrayBuffer>>();
  entries.set("project.json", encodeJson(contents.project));
  entries.set("screenplay.json", encodeJson(contents.screenplay));
  entries.set("revisions/index.json", encodeJson(contents.revisionIndex));
  for (const [revisionId, snapshot] of contents.revisionSnapshots) {
    entries.set(revisionPath(revisionId), encodeJson(snapshot));
  }
  for (const [path, value] of contents.otherEntries) {
    if (!entries.has(path)) entries.set(path, encodeJson(value));
  }

  const manifestEntries: Record<string, { sha256: string; bytes: number }> = {};
  for (const [path, bytes] of entries) {
    manifestEntries[path] = { sha256: await sha256Hex(bytes), bytes: bytes.length };
  }

  const manifest: Manifest = {
    format: FILE_MIME_TYPE,
    formatVersion: CURRENT_FORMAT_VERSION,
    createdBy: options.createdBy,
    savedBy: { app: PRODUCT_NAME, appVersion: options.appVersion },
    savedAt: options.savedAt,
    projectId: contents.project.id,
    entries: manifestEntries,
  };

  // mimetype goes first and uncompressed so other tools can identify the file
  // from its opening bytes, the same convention EPUB and OpenDocument use.
  const zippable: Zippable = {
    mimetype: [new TextEncoder().encode(FILE_MIME_TYPE), { level: 0 }],
    "manifest.json": encodeJson(manifest),
  };
  for (const [path, bytes] of entries) zippable[path] = bytes;

  // A fixed timestamp keeps the zip itself identical for identical content.
  return zipSync(zippable, { level: 6, mtime: options.savedAt });
}