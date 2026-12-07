import { useCallback, useEffect, useRef, useState } from "react";
import type { AppInfo, ProjectContents } from "../../core/format/write";
import type { ScreenplayElement, TitlePage } from "../../core/model/screenplay";
import { chooseSaveTarget, openProjectFile, writeToTarget, type FileTarget } from "../../platform/files/files";
import { recallFileTarget } from "../../platform/files/handles";
import { openDatabase } from "../../platform/storage/db";
import { requestPersistentStorage } from "../../platform/storage/persist";
import {
  hasUnsavedChanges,
  listRecentProjects,
  loadWorkingCopy,
  saveWorkingCopy,
  touchRecentProject,
} from "../../platform/storage/workingCopy";
import {
  addCheckpoint,
  dueForAutoCheckpoint,
  listRevisions,
  renameRevision,
  restoreRevision,
  type Revision,
} from "../../core/revisions/revisions";
import type { Screenplay } from "../../core/model/screenplay";
import { Autosaver } from "./autosaver";
import {
  THIS_APP,
  fileErrorMessage,
  readOpenedBytes,
  saveContentsToFile,
  storeOpenedProject,
  suggestedFileName,
} from "./fileActions";

// Keeps the open project safe in the browser's own storage as the writer
// works, brings it back after a crash, and saves to and opens real files.

const db = openDatabase();

export type SaveState =
  | { kind: "idle" }
  | { kind: "saving" }
  | { kind: "saved"; at: string }
  | { kind: "failed"; message: string };

export type FileState = {
  /** The file this project saves to, or null if it was never saved. */
  name: string | null;
  /** When it was last saved to or opened from that file. */
  savedAt: string | null;
  /** True when there are changes the file does not have yet. */
  changed: boolean;
  busy: boolean;
};

export type ProjectState =
  | { status: "loading" }
  | {
      status: "ready";
      contents: ProjectContents;
      /** When the restored work was last saved, if it was never saved to a file. */
      restoredFrom: string | null;
      /** Goes up each time a different file is opened, so the editor starts fresh. */
      openCount: number;
    };

type Options = {
  makeNew: () => ProjectContents;
  /** Open the project used last, instead of the new one. */
  reopenLast: boolean;
};

export function useProject({ makeNew, reopenLast }: Options) {
  const [state, setState] = useState<ProjectState>({ status: "loading" });
  const [save, setSave] = useState<SaveState>({ kind: "idle" });
  const [file, setFile] = useState<FileState>({ name: null, savedAt: null, changed: false, busy: false });
  const [notice, setNotice] = useState<string | null>(null);
  const [titlePage, setTitlePageState] = useState<TitlePage>({ authors: [] });
  const [revisions, setRevisions] = useState<Revision[]>([]);

  // The latest pieces, read only when a save actually happens.
  const base = useRef<ProjectContents | null>(null);
  const readElements = useRef<(() => ScreenplayElement[]) | null>(null);
  const titleRef = useRef<TitlePage>(titlePage);
  const target = useRef<FileTarget | null>(null);
  const createdBy = useRef<AppInfo>(THIS_APP);
  const busy = useRef(false);

  const saver = useRef<Autosaver | null>(null);

  const current = useCallback((): ProjectContents | null => {
    const start = base.current;
    if (!start) return null;
    return {
      ...start,
      screenplay: {
        ...start.screenplay,
        titlePage: titleRef.current,
        elements: readElements.current ? readElements.current() : start.screenplay.elements,
      },
    };
  }, []);

  /** Keeps new revisions with the project, leaving the script itself to the editor. */
  const keepRevisions = useCallback((withRevisions: ProjectContents) => {
    const start = base.current;
    if (!start) return;
    base.current = {
      ...start,
      revisionIndex: withRevisions.revisionIndex,
      revisionSnapshots: withRevisions.revisionSnapshots,
    };
    setRevisions(listRevisions(base.current));
  }, []);

  /** Shows a project in the editor and title page. */
  const show = useCallback((contents: ProjectContents, restoredFrom: string | null) => {
    base.current = contents;
    readElements.current = null;
    titleRef.current = contents.screenplay.titlePage;
    setTitlePageState(contents.screenplay.titlePage);
    setRevisions(listRevisions(contents));
    setState((s) => ({
      status: "ready",
      contents,
      restoredFrom,
      openCount: s.status === "ready" ? s.openCount + 1 : 0,
    }));
  }, []);

  // Load once: the last project if asked, its saved working copy if there is one, otherwise a new project.
  const [makeNewOnce] = useState(() => makeNew);
  useEffect(() => {
    let cancelled = false;
    void requestPersistentStorage();
    const fresh = makeNewOnce();
    void (async () => {
      let projectId = fresh.project.id;
      if (reopenLast) {
        const recent = await listRecentProjects(db, 1);
        if (recent.ok && recent.value[0]) projectId = recent.value[0].projectId;
      }
      let result = await loadWorkingCopy(db, projectId);
      if (result.ok && !result.value && projectId !== fresh.project.id) {
        projectId = fresh.project.id;
        result = await loadWorkingCopy(db, projectId);
      }
      const recalled = await recallFileTarget(db, projectId);
      if (cancelled) return;
      const copy = result.ok ? result.value : null;
      const contents = copy?.contents ?? fresh;
      target.current = recalled.ok ? recalled.value : null;
      setFile({
        name: target.current?.name ?? null,
        savedAt: copy?.savedToFileAt ?? null,
        changed: copy ? hasUnsavedChanges(copy) : false,
        busy: false,
      });
      show(contents, copy && hasUnsavedChanges(copy) ? copy.updatedAt : null);
      if (!result.ok) setSave({ kind: "failed", message: result.error.message });
      if (reopenLast) void touchRecentProject(db, { projectId, title: contents.project.title }, new Date().toISOString());
    })();
    return () => {
      cancelled = true;
    };
  }, [makeNewOnce, reopenLast, show]);

  // The autosaver, and saving straight away when the tab is hidden or closed.
  useEffect(() => {
    const autosaver = new Autosaver(async () => {
      let contents = current();
      if (!contents) return;
      setSave({ kind: "saving" });
      const now = new Date().toISOString();
      // Every ten minutes or so of writing, a checkpoint goes into the revision history.
      if (dueForAutoCheckpoint(contents, now)) {
        contents = await addCheckpoint(contents, { kind: "auto", now });
        keepRevisions(contents);
      }
      const result = await saveWorkingCopy(db, contents, now);
      setSave(result.ok ? { kind: "saved", at: now } : { kind: "failed", message: result.error.message });
    });
    saver.current = autosaver;

    const flush = () => void autosaver.flush();
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flush();
    };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", onVisibility);
      flush();
      autosaver.dispose();
      saver.current = null;
    };
  }, [current, keepRevisions]);

  const markChanged = useCallback(() => {
    saver.current?.changed();
    setFile((f) => (f.changed ? f : { ...f, changed: true }));
  }, []);

  /** Give to ScriptEditor's onDocChange. */
  const onDocChange = useCallback(
    (read: () => ScreenplayElement[]) => {
      readElements.current = read;
      markChanged();
    },
    [markChanged],
  );

  const setTitlePage = useCallback(
    (next: TitlePage) => {
      titleRef.current = next;
      setTitlePageState(next);
      markChanged();
    },
    [markChanged],
  );

  const dismissRestored = useCallback(() => {
    setState((s) => (s.status === "ready" ? { ...s, restoredFrom: null } : s));
  }, []);

  // Only one Save or Open at a time, so a double press cannot write twice.
  const runExclusive = useCallback(async (action: () => Promise<void>) => {
    if (busy.current) return;
    busy.current = true;
    setFile((f) => ({ ...f, busy: true }));
    try {
      await action();
    } finally {
      busy.current = false;
      setFile((f) => ({ ...f, busy: false }));
    }
  }, []);

  /** Save writes to the same file again. Save As, or a first save, asks where. */
  const saveToFile = useCallback(
    (mode: "save" | "save-as") =>
      runExclusive(async () => {
        // Anything still waiting is stored first, so the browser copy and the file match afterwards.
        await saver.current?.flush();
        const latest = current();
        if (!latest) return;
        let chosen = target.current;
        if (!chosen || mode === "save-as") {
          const picked = await chooseSaveTarget(suggestedFileName(latest));
          if (!picked.ok) return setNotice(fileErrorMessage(picked.error));
          chosen = picked.value;
        }
        const now = new Date().toISOString();
        // Each save to a file is also a checkpoint in the revision history.
        const contents = await addCheckpoint(latest, { kind: "save", now });
        const result = await saveContentsToFile(db, writeToTarget, contents, chosen, createdBy.current, now);
        if (!result.ok) return setNotice(fileErrorMessage(result.error));
        base.current = result.value;
        setRevisions(listRevisions(result.value));
        target.current = chosen;
        setNotice(null);
        setFile({ name: chosen.name, savedAt: now, changed: false, busy: true });
        setSave({ kind: "saved", at: now });
        void touchRecentProject(db, { projectId: result.value.project.id, title: result.value.project.title }, now);
      }),
    [current, runExclusive],
  );

  const openFile = useCallback(
    () =>
      runExclusive(async () => {
        // The current project stays safe in the browser before another one replaces it.
        await saver.current?.flush();
        const picked = await openProjectFile();
        if (!picked.ok) return setNotice(fileErrorMessage(picked.error));
        const opened = await readOpenedBytes(picked.value.bytes);
        if (!opened.ok) return setNotice(fileErrorMessage(opened.error));
        const now = new Date().toISOString();
        const stored = await storeOpenedProject(db, opened.value, picked.value.target, now);
        const { contents } = opened.value;
        target.current = picked.value.target;
        createdBy.current = opened.value.createdBy;
        setFile({ name: picked.value.target.name, savedAt: now, changed: false, busy: true });
        setSave({ kind: "idle" });
        show(contents, null);
        void touchRecentProject(db, { projectId: contents.project.id, title: contents.project.title }, now);
        const problems = opened.value.problems.join(" ");
        const storeProblem = stored.ok ? "" : fileErrorMessage(stored.error);
        setNotice([problems, storeProblem].filter(Boolean).join(" ") || null);
      }),
    [runExclusive, show],
  );

  const dismissNotice = useCallback(() => setNotice(null), []);

  /** Keeps the script as it is now as a draft with a name. */
  const saveNamedDraft = useCallback(
    async (name: string) => {
      const contents = current();
      if (!contents) return;
      keepRevisions(await addCheckpoint(contents, { kind: "named", name, now: new Date().toISOString() }));
      markChanged();
    },
    [current, keepRevisions, markChanged],
  );

  const renameDraft = useCallback(
    (revisionId: string, name: string) => {
      if (!base.current) return;
      keepRevisions(renameRevision(base.current, revisionId, name));
      markChanged();
    },
    [keepRevisions, markChanged],
  );

  /** The script as it was in a draft, for a read-only look. */
  const draftScreenplay = useCallback(
    (revisionId: string): Screenplay | null => base.current?.revisionSnapshots.get(revisionId) ?? null,
    [],
  );

  /** Brings back a draft. The script as it was just before is kept as a draft too. */
  const restoreDraft = useCallback(
    (revisionId: string) =>
      runExclusive(async () => {
        await saver.current?.flush();
        const contents = current();
        if (!contents) return;
        const restored = await restoreRevision(contents, revisionId, new Date().toISOString());
        if (!restored.ok) return setNotice("That draft could not be found.");
        show(restored.value, null);
        markChanged();
        setNotice("The draft is back. The script as it was a moment ago is kept in Drafts, marked \"Before restoring\".");
      }),
    [current, markChanged, runExclusive, show],
  );

  return {
    state,
    save,
    file,
    notice,
    titlePage,
    setTitlePage,
    onDocChange,
    dismissRestored,
    dismissNotice,
    saveToFile,
    openFile,
    revisions,
    saveNamedDraft,
    renameDraft,
    draftScreenplay,
    restoreDraft,
    /** The project as it is right now, including unsaved typing. */
    snapshot: current,
  };
}
