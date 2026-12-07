import type { ProjectContents } from "../../core/format/write";
import { newId } from "../../core/model/ids";
import { DEFAULT_PROJECT_SETTINGS, type PageSpecId } from "../../core/model/project";
import type { ImportedScript } from "../import/fdx";

export type NewProjectOptions = {
  title: string;
  pageSpec: PageSpecId;
};

/** A new script: the title on its title page and one empty scene heading to start typing in. */
export function makeNewProject(options: NewProjectOptions, now: string): ProjectContents {
  const title = options.title.trim() || "Untitled";
  return {
    project: {
      id: newId(),
      title,
      createdAt: now,
      updatedAt: now,
      settings: { ...DEFAULT_PROJECT_SETTINGS, pageSpec: options.pageSpec },
    },
    screenplay: {
      titlePage: { title, authors: [] },
      elements: [{ id: newId(), type: "sceneHeading", content: [] }],
    },
    revisionIndex: { revisions: [] },
    revisionSnapshots: new Map(),
    otherEntries: new Map(),
  };
}

/** A script brought in from another app, ready to store and open. */
export function makeImportedProject(
  imported: Pick<ImportedScript, "screenplay" | "pageSpec" | "sceneNumbers">,
  fallbackTitle: string,
  now: string,
): ProjectContents {
  const title = imported.screenplay.titlePage.title?.trim() || fallbackTitle.trim() || "Untitled";
  return {
    project: {
      id: newId(),
      title,
      createdAt: now,
      updatedAt: now,
      settings: { ...DEFAULT_PROJECT_SETTINGS, pageSpec: imported.pageSpec, sceneNumbers: imported.sceneNumbers },
    },
    screenplay: imported.screenplay,
    revisionIndex: { revisions: [] },
    revisionSnapshots: new Map(),
    otherEntries: new Map(),
  };
}
