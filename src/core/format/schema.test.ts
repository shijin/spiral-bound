import { describe, expect, it } from "vitest";
import { FILE_MIME_TYPE } from "../../config/product";
import { newId } from "../model/ids";
import { parseManifest, parseProject, parseRevisionIndex, parseScreenplay } from "./schema";

const now = "2026-12-07T09:41:12.000Z";

const validScreenplay = {
  titlePage: { title: "The Last Ferry", authors: ["A. Student"] },
  elements: [
    { id: newId(), type: "sceneHeading", content: [{ text: "EXT. FORT KOCHI JETTY - NIGHT" }] },
    {
      id: newId(),
      type: "dialogue",
      content: [{ text: "നീ എവിടെ? " }, { text: "You said nine.", marks: ["italic"] }],
    },
  ],
};

describe("parseScreenplay", () => {
  it("accepts a valid screenplay", () => {
    expect(parseScreenplay(validScreenplay).ok).toBe(true);
  });

  it("keeps fields it does not know, so newer data is never lost", () => {
    const result = parseScreenplay({ ...validScreenplay, futureField: { x: 1 } });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value).toHaveProperty("futureField", { x: 1 });
  });

  it("rejects an unknown element type and says where", () => {
    const result = parseScreenplay({
      ...validScreenplay,
      elements: [{ id: newId(), type: "song", content: [] }],
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.entry).toBe("screenplay.json");
      expect(result.error.issues[0]).toMatch(/^elements\.0\.type/);
    }
  });

  it("rejects a title page without an authors list", () => {
    const result = parseScreenplay({ ...validScreenplay, titlePage: { title: "No authors" } });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.issues[0]).toMatch(/^titlePage\.authors/);
  });
});

describe("parseProject", () => {
  const project = {
    id: newId(),
    title: "The Last Ferry",
    createdAt: now,
    updatedAt: now,
    settings: { pageSpec: "a4", sceneNumbers: "off", showMoreContinued: true },
  };

  it("accepts an A4 project", () => {
    expect(parseProject(project).ok).toBe(true);
  });

  it("rejects an unknown page size", () => {
    const result = parseProject({ ...project, settings: { ...project.settings, pageSpec: "legal" } });
    expect(result.ok).toBe(false);
  });
});

describe("parseManifest", () => {
  const manifest = {
    format: FILE_MIME_TYPE,
    formatVersion: 1,
    createdBy: { app: "Spiral Bound", appVersion: "0.1.0" },
    savedBy: { app: "Spiral Bound", appVersion: "0.1.0" },
    savedAt: now,
    projectId: newId(),
    entries: { "screenplay.json": { sha256: "a".repeat(64), bytes: 1388 } },
  };

  it("accepts a valid manifest", () => {
    expect(parseManifest(manifest).ok).toBe(true);
  });

  it("rejects a zip that is not one of our project files", () => {
    expect(parseManifest({ ...manifest, format: "application/zip" }).ok).toBe(false);
  });
});

describe("parseRevisionIndex", () => {
  it("accepts a named draft", () => {
    const index = {
      revisions: [
        {
          id: newId(),
          createdAt: now,
          kind: "named",
          name: "Draft 1 for mentor",
          parentId: null,
          pageCount: 1,
          sha256: "b".repeat(64),
        },
      ],
    };
    expect(parseRevisionIndex(index).ok).toBe(true);
  });
});