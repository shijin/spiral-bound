import { strFromU8, unzipSync, type Unzipped } from "fflate";
import { describe, expect, it } from "vitest";
import { FILE_MIME_TYPE } from "../../config/product";
import { newId } from "../model/ids";
import { DEFAULT_PROJECT_SETTINGS } from "../model/project";
import { sha256Hex } from "./encode";
import { revisionPath, writeProjectFile, type ProjectContents } from "./write";

const savedAt = "2026-12-07T09:41:12.000Z";
const options = { savedAt, appVersion: "0.1.0", createdBy: { app: "Spiral Bound", appVersion: "0.1.0" } };

function sampleContents(): ProjectContents {
  const revisionId = newId();
  const screenplay = {
    titlePage: { title: "The Last Ferry", authors: ["A. Student"] },
    elements: [
      { id: newId(), type: "sceneHeading" as const, content: [{ text: "EXT. FORT KOCHI JETTY - NIGHT" }] },
    ],
  };
  return {
    project: {
      id: newId(),
      title: "The Last Ferry",
      createdAt: savedAt,
      updatedAt: savedAt,
      settings: DEFAULT_PROJECT_SETTINGS,
    },
    screenplay,
    revisionIndex: {
      revisions: [
        { id: revisionId, createdAt: savedAt, kind: "named", name: "Draft 1", parentId: null, pageCount: 1, sha256: "0".repeat(64) },
      ],
    },
    revisionSnapshots: new Map([[revisionId, screenplay]]),
    otherEntries: new Map([["story/characters.json", { items: [{ id: "keep-me" }] }]]),
  };
}

function entry(files: Unzipped, path: string): Uint8Array {
  const bytes = files[path];
  if (!bytes) throw new Error(`missing entry ${path}`);
  return bytes;
}

describe("writeProjectFile", () => {
  it("puts an uncompressed mimetype first", async () => {
    const bytes = await writeProjectFile(sampleContents(), options);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    expect(view.getUint32(0, true)).toBe(0x04034b50); // zip local file header
    expect(view.getUint16(8, true)).toBe(0); // stored, not compressed
    const nameLength = view.getUint16(26, true);
    const extraLength = view.getUint16(28, true);
    expect(strFromU8(bytes.subarray(30, 30 + nameLength))).toBe("mimetype");
    const dataStart = 30 + nameLength + extraLength;
    expect(strFromU8(bytes.subarray(dataStart, dataStart + FILE_MIME_TYPE.length))).toBe(FILE_MIME_TYPE);
  });

  it("records a correct checksum and size for every entry", async () => {
    const contents = sampleContents();
    const files = unzipSync(await writeProjectFile(contents, options));
    const manifest = JSON.parse(strFromU8(entry(files, "manifest.json"))) as {
      entries: Record<string, { sha256: string; bytes: number }>;
    };
    const revisionId = contents.revisionIndex.revisions[0]?.id ?? "";
    expect(Object.keys(manifest.entries).sort()).toEqual(
      ["project.json", "revisions/index.json", revisionPath(revisionId), "screenplay.json", "story/characters.json"].sort(),
    );
    for (const [path, info] of Object.entries(manifest.entries)) {
      const bytes = new Uint8Array(entry(files, path));
      expect(await sha256Hex(bytes)).toBe(info.sha256);
      expect(bytes.length).toBe(info.bytes);
    }
  });

  it("keeps entries this version does not use", async () => {
    const files = unzipSync(await writeProjectFile(sampleContents(), options));
    expect(JSON.parse(strFromU8(entry(files, "story/characters.json")))).toEqual({ items: [{ id: "keep-me" }] });
  });

  it("writes identical bytes for identical content", async () => {
    const contents = sampleContents();
    const first = await writeProjectFile(contents, options);
    const second = await writeProjectFile(contents, options);
    expect(second).toEqual(first);
  });
});