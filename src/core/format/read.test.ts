import { strFromU8, strToU8, unzipSync, zipSync, type Unzipped } from "fflate";
import { describe, expect, it } from "vitest";
import { newId } from "../model/ids";
import { DEFAULT_PROJECT_SETTINGS } from "../model/project";
import type { Screenplay } from "../model/screenplay";
import { readProjectFile } from "./read";
import { writeProjectFile, type ProjectContents } from "./write";

const savedAt = "2026-12-07T09:41:12.000Z";
const options = { savedAt, appVersion: "0.1.0", createdBy: { app: "Spiral Bound", appVersion: "0.1.0" } };

function sampleContents(withRevision = true, screenplayOverride?: Screenplay): ProjectContents {
  const revisionId = newId();
  const screenplay: Screenplay = screenplayOverride ?? {
    titlePage: { title: "The Last Ferry", authors: ["A. Student"] },
    elements: [
      { id: newId(), type: "sceneHeading", content: [{ text: "EXT. FORT KOCHI JETTY - NIGHT" }] },
      { id: newId(), type: "dialogue", content: [{ text: "നീ എവിടെ ആയിരുന്നു? You said nine." }] },
    ],
  };
  return {
    project: { id: newId(), title: "The Last Ferry", createdAt: savedAt, updatedAt: savedAt, settings: DEFAULT_PROJECT_SETTINGS },
    screenplay,
    revisionIndex: {
      revisions: withRevision
        ? [{ id: revisionId, createdAt: savedAt, kind: "named", name: "Draft 1", parentId: null, pageCount: 1, sha256: "0".repeat(64) }]
        : [],
    },
    revisionSnapshots: withRevision ? new Map([[revisionId, screenplay]]) : new Map(),
    otherEntries: new Map([["story/characters.json", { items: [{ id: "keep-me" }] }]]),
  };
}

function entry(files: Unzipped, path: string): Uint8Array {
  const bytes = files[path];
  if (!bytes) throw new Error(`missing entry ${path}`);
  return bytes;
}

// Rebuilds a zip after a change, keeping mimetype first as the writer does.
function rezip(bytes: Uint8Array, change: (files: Unzipped) => void): Uint8Array {
  const files = unzipSync(bytes);
  change(files);
  const { mimetype, ...rest } = files;
  if (!mimetype) throw new Error("no mimetype");
  return zipSync({ mimetype: [mimetype, { level: 0 }], ...rest });
}

describe("readProjectFile", () => {
  it("reads back exactly what was written", async () => {
    const contents = sampleContents();
    const result = await readProjectFile(await writeProjectFile(contents, options));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.contents).toEqual(contents);
    expect(result.value.problems).toEqual([]);
    expect(result.value.recoveredFromRevisionId).toBeNull();
  });

  it("reports a file that is not a zip as corrupt", async () => {
    const result = await readProjectFile(strToU8("hello"));
    expect(result).toMatchObject({ ok: false, error: { kind: "corrupt" } });
  });

  it("reports a truncated file as corrupt", async () => {
    const bytes = await writeProjectFile(sampleContents(), options);
    const result = await readProjectFile(bytes.subarray(0, Math.floor(bytes.length / 2)));
    expect(result).toMatchObject({ ok: false, error: { kind: "corrupt" } });
  });

  it("recognises a zip that is not a project file", async () => {
    const result = await readProjectFile(zipSync({ "notes.txt": strToU8("hi") }));
    expect(result).toEqual({ ok: false, error: { kind: "not-a-project" } });
  });

  it("refuses a file from a newer app version", async () => {
    const bytes = rezip(await writeProjectFile(sampleContents(), options), (files) => {
      const manifest = JSON.parse(strFromU8(entry(files, "manifest.json"))) as Record<string, unknown>;
      files["manifest.json"] = strToU8(JSON.stringify({ ...manifest, formatVersion: 99 }));
    });
    const result = await readProjectFile(bytes);
    expect(result).toEqual({ ok: false, error: { kind: "newer-version", formatVersion: 99 } });
  });

  it("opens the latest intact draft when the screenplay is damaged, and keeps the damaged copy", async () => {
    const contents = sampleContents();
    const bytes = rezip(await writeProjectFile(contents, options), (files) => {
      files["screenplay.json"] = strToU8(strFromU8(entry(files, "screenplay.json")).replace("nine", "ten"));
    });
    const result = await readProjectFile(bytes);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.recoveredFromRevisionId).not.toBeNull();
    expect(result.value.contents.screenplay).toEqual(contents.screenplay);
    expect(result.value.contents.otherEntries.has("recovered/screenplay-damaged.json")).toBe(true);
    expect(result.value.problems.length).toBeGreaterThan(0);
  });

  it("reports corrupt when the screenplay is damaged and there is no draft to fall back on", async () => {
    const bytes = rezip(await writeProjectFile(sampleContents(false), options), (files) => {
      files["screenplay.json"] = strToU8("{ broken");
    });
    const result = await readProjectFile(bytes);
    expect(result).toMatchObject({ ok: false, error: { kind: "corrupt" } });
  });

  it("gives duplicated element IDs a fresh ID instead of rejecting the file", async () => {
    const sharedId = newId();
    const screenplay: Screenplay = {
      titlePage: { authors: [] },
      elements: [
        { id: sharedId, type: "action", content: [{ text: "One." }] },
        { id: sharedId, type: "action", content: [{ text: "Two." }] },
      ],
    };
    const result = await readProjectFile(await writeProjectFile(sampleContents(false, screenplay), options));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const [first, second] = result.value.contents.screenplay.elements;
    expect(first?.id).toBe(sharedId);
    expect(second?.id).not.toBe(sharedId);
    expect(result.value.problems).toContain("1 element(s) had a duplicated ID and were given a new one.");
  });
});