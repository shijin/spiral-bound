import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { encodeJson, sha256Hex } from "../../src/core/format/encode";
import { readProjectFile } from "../../src/core/format/read";
import { CURRENT_FORMAT_VERSION } from "../../src/core/format/schema";
import { revisionPath, writeProjectFile, type ProjectContents } from "../../src/core/format/write";
import { DEFAULT_PROJECT_SETTINGS } from "../../src/core/model/project";
import type { Screenplay } from "../../src/core/model/screenplay";

// Frozen sample files, one per format version. They are never edited or
// regenerated: every future version of the app must still open every one.
const FIXTURE_DIR = join(process.cwd(), "tests", "fixtures", "formats");

const savedAt = "2026-12-07T09:41:12.000Z";
const options = { savedAt, appVersion: "0.1.0", createdBy: { app: "Spiral Bound", appVersion: "0.1.0" } };

async function sample(): Promise<ProjectContents> {
  const draft: Screenplay = {
    titlePage: { title: "The Last Ferry", credit: "Written by", authors: ["A. Student"], draftLabel: "First draft", draftDate: "2026-12-07" },
    elements: [
      { id: "9c7e1a40-2f5b-4d6e-8a13-b0f4c2d7e981", type: "sceneHeading", content: [{ text: "EXT. FORT KOCHI JETTY - NIGHT" }] },
      {
        id: "1d4b8f02-6a3c-4e71-9b25-c8e0a7f3d164",
        type: "action",
        content: [
          { text: "Rain on the water. MEERA (30s) waits under a broken lamp, holding a " },
          { text: "sealed", marks: ["italic"] },
          { text: " envelope." },
        ],
      },
      { id: "6f2a9d31-0b8e-4c57-a4f6-1e9c3b5d7a28", type: "character", content: [{ text: "MEERA" }] },
      { id: "b8e3c5a7-4d19-4f02-8c6b-7a1e0d9f2b53", type: "parenthetical", content: [{ text: "(not turning around)" }] },
      { id: "2a7f0c94-8e61-4b3d-9f57-d4c1b6e8a092", type: "dialogue", content: [{ text: "നീ എവിടെ ആയിരുന്നു? You said nine." }] },
    ],
  };
  const current: Screenplay = {
    ...draft,
    elements: [
      ...draft.elements,
      { id: "e5c1b7d8-3a42-4f9e-b0d6-8f2a4c6e1b37", type: "transition", content: [{ text: "CUT TO:" }] },
    ],
  };
  const autoId = "5e0c2a77-1b3d-4c88-a2f4-6d9e0b1c7a35";
  const namedId = "e2d94b18-7c6a-4f0e-b5d1-93a8c4f27e66";
  return {
    project: {
      id: "3b1f6c52-8d0e-4f7a-9a51-2c4e8b7d9f10",
      title: "The Last Ferry",
      createdAt: "2026-12-06T14:02:00.000Z",
      updatedAt: savedAt,
      settings: DEFAULT_PROJECT_SETTINGS,
    },
    screenplay: current,
    revisionIndex: {
      revisions: [
        { id: autoId, createdAt: "2026-12-06T14:30:00.000Z", kind: "auto", name: null, parentId: null, pageCount: 1, sha256: await sha256Hex(encodeJson(draft)) },
        { id: namedId, createdAt: savedAt, kind: "named", name: "Draft 1 for mentor", parentId: autoId, pageCount: 1, sha256: await sha256Hex(encodeJson(current)) },
      ],
    },
    revisionSnapshots: new Map([
      [autoId, draft],
      [namedId, current],
    ]),
    otherEntries: new Map(),
  };
}

// Run only on purpose, once per new format version:
//   MAKE_FIXTURE=1 pnpm vitest run tests/format
describe.runIf(process.env.MAKE_FIXTURE === "1")("make the fixture for the current format version", () => {
  it("writes it once and refuses to overwrite", async () => {
    const path = join(FIXTURE_DIR, `v${CURRENT_FORMAT_VERSION}-sample.spiral`);
    if (existsSync(path)) throw new Error(`${path} already exists. Fixtures are frozen and must never be regenerated.`);
    mkdirSync(FIXTURE_DIR, { recursive: true });
    writeFileSync(path, await writeProjectFile(await sample(), options));
    expect(existsSync(path)).toBe(true);
    expect(revisionPath("x")).toBe("revisions/r-x.json");
  });
});

describe("frozen format fixtures", () => {
  const files = existsSync(FIXTURE_DIR) ? readdirSync(FIXTURE_DIR).filter((f) => f.endsWith(".spiral")) : [];

  it("has a fixture for every format version up to the current one", () => {
    for (let version = 1; version <= CURRENT_FORMAT_VERSION; version++) {
      expect(files).toContain(`v${version}-sample.spiral`);
    }
  });

  it.each(files)("opens %s with no problems", async (file) => {
    const result = await readProjectFile(new Uint8Array(readFileSync(join(FIXTURE_DIR, file))));
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.problems).toEqual([]);
  });
});