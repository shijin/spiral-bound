import type { ProjectContents } from "../format/write";
import { newId } from "../model/ids";
import { DEFAULT_PROJECT_SETTINGS } from "../model/project";

// Builds a small valid project for tests. Not used by the app itself.
export function makeSampleContents(title = "The Last Ferry"): ProjectContents {
  const now = "2026-12-07T09:00:00.000Z";
  return {
    project: { id: newId(), title, createdAt: now, updatedAt: now, settings: DEFAULT_PROJECT_SETTINGS },
    screenplay: {
      titlePage: { title, authors: ["A. Student"] },
      elements: [
        { id: newId(), type: "sceneHeading", content: [{ text: "EXT. FORT KOCHI JETTY - NIGHT" }] },
        { id: newId(), type: "dialogue", content: [{ text: "നീ എവിടെ ആയിരുന്നു?" }] },
      ],
    },
    revisionIndex: { revisions: [] },
    revisionSnapshots: new Map(),
    otherEntries: new Map(),
  };
}