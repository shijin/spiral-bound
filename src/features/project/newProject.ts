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

/** A copy of a script as a separate project, with its own id, so the two never mix. */
export function duplicateProject(contents: ProjectContents, title: string, now: string): ProjectContents {
  const copy = retitleProject(contents, title, now);
  return { ...copy, project: { ...copy.project, id: newId(), createdAt: now } };
}

/** Gives a script a new title, on its title page too, since that is the title the writer sees. */
export function retitleProject(contents: ProjectContents, title: string, now: string): ProjectContents {
  const clean = title.trim() || "Untitled";
  return {
    ...contents,
    project: { ...contents.project, title: clean, updatedAt: now },
    screenplay: { ...contents.screenplay, titlePage: { ...contents.screenplay.titlePage, title: clean } },
  };
}
