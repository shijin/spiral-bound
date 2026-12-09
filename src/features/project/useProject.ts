import { useCallback, useEffect, useRef, useState } from "react";
import type { AppInfo, ProjectContents } from "../../core/format/write";
import type { ScreenplayElement, TitlePage } from "../../core/model/screenplay";
import { chooseSaveTarget, openProjectFile, writeToTarget, type FileTarget } from "../../platform/files/files";
import { recallFileTarget, rememberFileHandle } from "../../platform/files/handles";
import { openDatabase, type RecentProject, type WorkingCopy } from "../../platform/storage/db";
import { requestPersistentStorage } from "../../platform/storage/persist";
import {
  hasUnsavedChanges,
  listRecentProjects,
  loadWorkingCopy,
  removeStoredProject,
  renameRecentProject,
  saveWorkingCopy,
  touchRecentProject,
} from "../../platform/storage/workingCopy";
import {
  addCheckpoint,
  dueForAutoCheckpoint,
  listRevisions,
  mergeRevisions,
  renameRevision,
  restoreRevision,
  type Revision,
} from "../../core/revisions/revisions";
import type { Screenplay } from "../../core/model/screenplay";
import { Autosaver } from "./autosaver";
import { describeImport, readFdx } from "../import/fdx";
import { readFountain } from "../import/fountain";
import { duplicateProject, makeImportedProject, makeNewProject, retitleProject, type NewProjectOptions } from "./newProject";
import { lockProject } from "../../platform/locks/projectLock";
import { readCharacters, writeCharacters, type Character } from "../characters/characters";
import { readRelationships, writeRelationships, type Relationship } from "../characters/relationships";
import { readShares, writeShares, type ShareRecord } from "../review/shares";
import { readReviewComments, writeReviewComments, type StoredComment } from "../review/inbox";
import { changeTheme as nextTheme, readTheme, writeTheme, type Theme, type ThemeChange } from "../story/theme";
import { changeEscalation, readClock, readDeadlines, writeClock, writeDeadlines, type Clock, type Deadline } from "../story/clock";
import { changeSceneMeta, readSceneMeta, writeSceneMeta, type CardColor, type SceneMeta } from "../../editor/scenes/sceneMeta";
import type { SceneNumberMode } from "../../core/model/project";
import { readSequences, writeSequences, type Sequence } from "../../editor/scenes/sequences";
import { changePegNote, readPegNotes, renamePegNote, writePegNotes, type PegNote } from "../structure/tentPegs";
import { readStructureChoice, writeStructureChoice, type StructureChoice } from "../structure/templates";
import {
  changeAnswer,
  changeExtraCast,
  changeMomentum,
  readSceneLab,
  writeSceneLab,
  type SceneLabEntry,
} from "../sceneLab/sceneLab";
import { readLineFlags, setLineFlag, writeLineFlags } from "../sceneLab/lineFlags";
import { readNotes, writeNotes, type Note } from "../notebook/notes";
import {
  THIS_APP,
  browserHasNewerWork,
  fileErrorMessage,
  keepBrowserWorkAsDraft,
  readOpenedBytes,
  saveContentsToFile,
  storeOpenedProject,
  suggestedFileName,
} from "./fileActions";

// Keeps the open project safe in the browser's own storage as the writer
// works, brings it back after a crash, and saves to and opens real files.

const db = openDatabase();

const LOCKED_MESSAGE = "This script is open in another tab. Make changes there, or close that tab and press Try again.";

type StoredProject = {
  contents: ProjectContents;
  /** Null for a project not yet stored in this browser. */
  copy: WorkingCopy | null;
  target: FileTarget | null;
};

type StoredLookup = { found: StoredProject } | { found: null; error: string | null };

async function readStoredProject(projectId: string): Promise<StoredLookup> {
  const loaded = await loadWorkingCopy(db, projectId);
  if (!loaded.ok) return { found: null, error: loaded.error.message };
  const copy = loaded.value;
  if (!copy) return { found: null, error: null };
  const recalled = await recallFileTarget(db, projectId);
  return { found: { contents: copy.contents, copy, target: recalled.ok ? recalled.value : null } };
}

/** The title shown in My Stories: the title page's, if it has one. */
function displayTitle(contents: ProjectContents): string {
  return contents.screenplay.titlePage.title?.trim() || contents.project.title || "Untitled";
}

// Awaited by every action, so My Stories never reads the list before it is up to date.
function rememberRecent(contents: ProjectContents, now = new Date().toISOString()) {
  return touchRecentProject(db, { projectId: contents.project.id, title: displayTitle(contents) }, now);
}

/** A script in My Stories, with what the list shows about it. */
export type StoryListItem = RecentProject & {
  /** When it was last changed in this browser. */
  changedAt: string | null;
  /** False when it has changes no file has. */
  savedToFile: boolean;
};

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

/** Asked when an opened file is older than this browser's work on the same script. */
export type NewerWorkQuestion = {
  title: string;
  fileSavedAt: string;
  browserChangedAt: string;
};

export type NewerWorkChoice = "browser" | "file";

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
  const [characters, setCharactersState] = useState<Character[]>([]);
  const [relationships, setRelationshipsState] = useState<Relationship[]>([]);
  const [shares, setSharesState] = useState<ShareRecord[]>([]);
  const [reviewComments, setReviewCommentsState] = useState<StoredComment[]>([]);
  const [theme, setThemeState] = useState<Theme | null>(null);
  const [deadlines, setDeadlinesState] = useState<Deadline[]>([]);
  const [clock, setClockState] = useState<Clock | null>(null);
  const [sequences, setSequencesState] = useState<Sequence[]>([]);
  const [pegNotes, setPegNotesState] = useState<PegNote[]>([]);
  const [structureChoice, setStructureChoiceState] = useState<StructureChoice | null>(null);
  const [lineFlags, setLineFlagsState] = useState<ReadonlyMap<string, readonly string[]>>(new Map());
  const [sceneLab, setSceneLabState] = useState<ReadonlyMap<string, SceneLabEntry>>(new Map());
  const [notes, setNotesState] = useState<Note[]>([]);
  const [sceneMeta, setSceneMetaState] = useState<ReadonlyMap<string, SceneMeta>>(new Map());

  // The latest pieces, read only when a save actually happens.
  const base = useRef<ProjectContents | null>(null);
  const readElements = useRef<(() => ScreenplayElement[]) | null>(null);
  const titleRef = useRef<TitlePage>(titlePage);
  const target = useRef<FileTarget | null>(null);
  const createdBy = useRef<AppInfo>(THIS_APP);
  const busy = useRef(false);

  const saver = useRef<Autosaver | null>(null);

  // Only one tab may change a script. Another tab shows it read only.
  const [lock, setLock] = useState<{ projectId: string; elsewhere: boolean } | null>(null);
  const [lockAttempt, setLockAttempt] = useState(0);
  const projectId = state.status === "ready" ? state.contents.project.id : null;
  const readOnly = lock !== null && lock.projectId === projectId && lock.elsewhere;
  const readOnlyRef = useRef(false);
  useEffect(() => {
    readOnlyRef.current = readOnly;
  }, [readOnly]);
  useEffect(() => {
    if (!projectId) return;
    let cancelled = false;
    let release: (() => void) | null = null;
    void lockProject(projectId).then((result) => {
      if (result.kind === "acquired") {
        if (cancelled) return result.release();
        release = result.release;
      }
      if (!cancelled) setLock({ projectId, elsewhere: result.kind === "held-elsewhere" });
    });
    return () => {
      cancelled = true;
      release?.();
    };
  }, [projectId, lockAttempt]);
  const retryLock = useCallback(() => setLockAttempt((n) => n + 1), []);

  // The question shown when an opened file is older than this browser's work.
  const [newerWork, setNewerWork] = useState<NewerWorkQuestion | null>(null);
  const answerNewerWork = useRef<((choice: NewerWorkChoice) => void) | null>(null);
  const askNewerWork = useCallback(
    (question: NewerWorkQuestion) =>
      new Promise<NewerWorkChoice>((resolve) => {
        answerNewerWork.current = resolve;
        setNewerWork(question);
      }),
    [],
  );
  const chooseNewerWork = useCallback((choice: NewerWorkChoice) => {
    answerNewerWork.current?.(choice);
    answerNewerWork.current = null;
    setNewerWork(null);
  }, []);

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
    // Merged rather than replaced: an automatic checkpoint and a named draft
    // can finish at the same moment, and neither may lose the other.
    base.current = { ...start, ...mergeRevisions(start, withRevisions) };
    setRevisions(listRevisions(base.current));
  }, []);

  /** Shows a project in the editor and title page. */
  const show = useCallback((contents: ProjectContents, restoredFrom: string | null) => {
    base.current = contents;
    readElements.current = null;
    titleRef.current = contents.screenplay.titlePage;
    setTitlePageState(contents.screenplay.titlePage);
    setRevisions(listRevisions(contents));
    setCharactersState(readCharacters(contents.otherEntries).characters);
    setRelationshipsState(readRelationships(contents.otherEntries));
    setSharesState(readShares(contents.otherEntries));
    setReviewCommentsState(readReviewComments(contents.otherEntries));
    setThemeState(readTheme(contents.otherEntries));
    setDeadlinesState(readDeadlines(contents.otherEntries));
    setClockState(readClock(contents.otherEntries));
    setSceneMetaState(readSceneMeta(contents.otherEntries));
    setSequencesState(readSequences(contents.otherEntries));
    setPegNotesState(readPegNotes(contents.otherEntries));
    setStructureChoiceState(readStructureChoice(contents.otherEntries));
    setSceneLabState(readSceneLab(contents.otherEntries));
    setLineFlagsState(readLineFlags(contents.otherEntries));
    setNotesState(readNotes(contents.otherEntries));
    setState((s) => ({
      status: "ready",
      contents,
      restoredFrom,
      openCount: s.status === "ready" ? s.openCount + 1 : 0,
    }));
  }, []);

  /** Puts a stored project on screen, with its file and save state. */
  const showStored = useCallback(
    (stored: StoredProject, showRestoredBanner: boolean) => {
      const { contents, copy } = stored;
      target.current = stored.target;
      createdBy.current = THIS_APP;
      setFile({
        name: stored.target?.name ?? null,
        savedAt: copy?.savedToFileAt ?? null,
        changed: copy ? hasUnsavedChanges(copy) : false,
        busy: false,
      });
      setSave({ kind: "idle" });
      show(contents, showRestoredBanner && copy && hasUnsavedChanges(copy) ? copy.updatedAt : null);
    },
    [show],
  );

  // Load once: the last project if asked, its saved working copy if there is one, otherwise a new project.
  const [makeNewOnce] = useState(() => makeNew);
  const remembersRecent = useRef(reopenLast);
  useEffect(() => {
    let cancelled = false;
    void requestPersistentStorage();
    const fresh = makeNewOnce();
    void (async () => {
      let lookup: StoredLookup = { found: null, error: null };
      if (reopenLast) {
        const recent = await listRecentProjects(db, 1);
        const lastId = recent.ok ? recent.value[0]?.projectId : undefined;
        if (lastId) lookup = await readStoredProject(lastId);
      }
      if (!lookup.found) lookup = await readStoredProject(fresh.project.id);
      const chosen: StoredProject = lookup.found ?? { contents: fresh, copy: null, target: null };
      if (cancelled) return;
      showStored(chosen, true);
      if (!lookup.found && lookup.error) setSave({ kind: "failed", message: lookup.error });
      // A brand new project joins My Stories once something is written in it.
      if (reopenLast && lookup.found) void rememberRecent(chosen.contents);
    })();
    return () => {
      cancelled = true;
    };
  }, [makeNewOnce, reopenLast, showStored]);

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
      if (result.ok && remembersRecent.current) await rememberRecent(contents, now);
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
    if (readOnlyRef.current) return;
    saver.current?.changed();
    setFile((f) => (f.changed ? f : { ...f, changed: true }));
  }, []);

  /** Saves anything waiting right away, for example before the app reloads to update. */
  const saveNow = useCallback(async () => {
    await saver.current?.flush();
  }, []);

  /** Give to ScriptEditor's onDocChange. */
  const onDocChange = useCallback(
    (read: () => ScreenplayElement[]) => {
      if (readOnlyRef.current) return;
      readElements.current = read;
      markChanged();
    },
    [markChanged],
  );

  const setTitlePage = useCallback(
    (next: TitlePage) => {
      if (readOnlyRef.current) return;
      titleRef.current = next;
      setTitlePageState(next);
      markChanged();
    },
    [markChanged],
  );

  /** Keeps the character profiles with the project. */
  const setCharacters = useCallback(
    (next: Character[]) => {
      const start = base.current;
      if (readOnlyRef.current || !start) return;
      base.current = { ...start, otherEntries: writeCharacters(start.otherEntries, next) };
      setCharactersState(next);
      markChanged();
    },
    [markChanged],
  );

  /** Changes a scene card's synopsis or colour. */
  const setSceneMeta = useCallback(
    (sceneId: string, change: { synopsis?: string; color?: CardColor | null }) => {
      const start = base.current;
      if (readOnlyRef.current || !start) return;
      const next = changeSceneMeta(readSceneMeta(start.otherEntries), sceneId, change);
      base.current = { ...start, otherEntries: writeSceneMeta(start.otherEntries, next) };
      setSceneMetaState(next);
      markChanged();
    },
    [markChanged],
  );

  /** One of the writer's answers in the Scene Lab. An empty answer is removed. */
  const changeLabAnswer = useCallback(
    (sceneId: string, key: string, value: string) => {
      const start = base.current;
      if (readOnlyRef.current || !start) return;
      const next = changeAnswer(readSceneLab(start.otherEntries), sceneId, key, value, new Date().toISOString());
      base.current = { ...start, otherEntries: writeSceneLab(start.otherEntries, next) };
      setSceneLabState(next);
      markChanged();
    },
    [markChanged],
  );

  /** One of the writer's momentum answers for a character in a scene. */
  const changeMomentumAnswer = useCallback(
    (sceneId: string, name: string, key: string, value: string) => {
      const start = base.current;
      if (readOnlyRef.current || !start) return;
      const next = changeMomentum(readSceneLab(start.otherEntries), sceneId, name, key, value, new Date().toISOString());
      base.current = { ...start, otherEntries: writeSceneLab(start.otherEntries, next) };
      setSceneLabState(next);
      markChanged();
    },
    [markChanged],
  );

  /** Turns one of the writer's flags on a line on or off. The line itself never changes. */
  const flagLine = useCallback(
    (lineId: string, key: string, on: boolean) => {
      const start = base.current;
      if (readOnlyRef.current || !start) return;
      const next = setLineFlag(readLineFlags(start.otherEntries), lineId, key, on);
      base.current = { ...start, otherEntries: writeLineFlags(start.otherEntries, next) };
      setLineFlagsState(next);
      markChanged();
    },
    [markChanged],
  );

  /** Adds a character with no lines to a scene's momentum, or takes them out. */
  const setSceneExtra = useCallback(
    (sceneId: string, name: string, present: boolean) => {
      const start = base.current;
      if (readOnlyRef.current || !start) return;
      const next = changeExtraCast(readSceneLab(start.otherEntries), sceneId, name, present, new Date().toISOString());
      base.current = { ...start, otherEntries: writeSceneLab(start.otherEntries, next) };
      setSceneLabState(next);
      markChanged();
    },
    [markChanged],
  );

  /** The writer's outline and scene for one tent peg. */
  const changePeg = useCallback(
    (peg: string, change: { outline?: string; sceneId?: string | null }) => {
      const start = base.current;
      if (readOnlyRef.current || !start) return;
      const next = changePegNote(readPegNotes(start.otherEntries), peg, change, new Date().toISOString());
      base.current = { ...start, otherEntries: writePegNotes(start.otherEntries, next) };
      setPegNotesState(next);
      markChanged();
    },
    [markChanged],
  );

  /**
   * The story's structure template and the writer's own beats. A renamed
   * beat takes its outline and scene with it.
   */
  const setStructureChoice = useCallback(
    (next: StructureChoice, renamed?: { from: string; to: string } | null) => {
      const start = base.current;
      if (readOnlyRef.current || !start) return;
      let entries = writeStructureChoice(start.otherEntries, next);
      if (renamed) {
        const moved = renamePegNote(readPegNotes(entries), renamed.from, renamed.to, next.updatedAt);
        entries = writePegNotes(entries, moved);
        setPegNotesState(moved);
      }
      base.current = { ...start, otherEntries: entries };
      setStructureChoiceState(next);
      markChanged();
    },
    [markChanged],
  );

  /** Keeps the relationships between characters with the project. */
  const setRelationships = useCallback(
    (next: Relationship[]) => {
      const start = base.current;
      if (readOnlyRef.current || !start) return;
      base.current = { ...start, otherEntries: writeRelationships(start.otherEntries, next) };
      setRelationshipsState(next);
      markChanged();
    },
    [markChanged],
  );

  /**
   * Keeps the writer's record of what they shared for review. Takes a change
   * rather than a list, because a share finishes uploading some time after
   * it starts and the list may have changed meanwhile.
   */
  const updateShares = useCallback(
    (change: (current: ShareRecord[]) => ShareRecord[]) => {
      const start = base.current;
      if (readOnlyRef.current || !start) return;
      const next = change(readShares(start.otherEntries));
      base.current = { ...start, otherEntries: writeShares(start.otherEntries, next) };
      setSharesState(next);
      markChanged();
    },
    [markChanged],
  );

  /** Keeps review comments pulled back from shares. Takes a change, like updateShares. */
  const updateReviewComments = useCallback(
    (change: (current: StoredComment[]) => StoredComment[]) => {
      const start = base.current;
      if (readOnlyRef.current || !start) return;
      const next = change(readReviewComments(start.otherEntries));
      base.current = { ...start, otherEntries: writeReviewComments(start.otherEntries, next) };
      setReviewCommentsState(next);
      markChanged();
    },
    [markChanged],
  );

  /** The story's theme, in the writer's words. */
  const changeTheme = useCallback(
    (change: ThemeChange) => {
      const start = base.current;
      if (readOnlyRef.current || !start) return;
      const next = nextTheme(readTheme(start.otherEntries), change, new Date().toISOString());
      base.current = { ...start, otherEntries: writeTheme(start.otherEntries, next) };
      setThemeState(next);
      markChanged();
    },
    [markChanged],
  );

  /** The story's and characters' deadlines. */
  const setDeadlines = useCallback(
    (next: Deadline[]) => {
      const start = base.current;
      if (readOnlyRef.current || !start) return;
      base.current = { ...start, otherEntries: writeDeadlines(start.otherEntries, next) };
      setDeadlinesState(next);
      markChanged();
    },
    [markChanged],
  );

  /** How the pressure of the clock builds, in the writer's words. */
  const setEscalation = useCallback(
    (text: string) => {
      const start = base.current;
      if (readOnlyRef.current || !start) return;
      const next = changeEscalation(readClock(start.otherEntries), text, new Date().toISOString());
      base.current = { ...start, otherEntries: writeClock(start.otherEntries, next) };
      setClockState(next);
      markChanged();
    },
    [markChanged],
  );

  /** Keeps the named runs of scenes with the project. */
  const setSequences = useCallback(
    (next: Sequence[]) => {
      const start = base.current;
      if (readOnlyRef.current || !start) return;
      base.current = { ...start, otherEntries: writeSequences(start.otherEntries, next) };
      setSequencesState(next);
      markChanged();
    },
    [markChanged],
  );

  /** Keeps the notebook with the project. */
  const setNotes = useCallback(
    (next: Note[]) => {
      const start = base.current;
      if (readOnlyRef.current || !start) return;
      base.current = { ...start, otherEntries: writeNotes(start.otherEntries, next) };
      setNotesState(next);
      markChanged();
    },
    [markChanged],
  );

  /** Where scene numbers show: not at all, the left margin, or both margins. Also used by the PDF. */
  const setSceneNumbers = useCallback(
    (mode: SceneNumberMode) => {
      const start = base.current;
      if (readOnlyRef.current || !start) return;
      const project = { ...start.project, settings: { ...start.project.settings, sceneNumbers: mode } };
      base.current = { ...start, project };
      setState((s) => (s.status === "ready" ? { ...s, contents: { ...s.contents, project } } : s));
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
        if (readOnlyRef.current) return setNotice(LOCKED_MESSAGE);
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
        await rememberRecent(result.value, now);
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

        // The browser may hold newer work on this script than the file. Ask before replacing it.
        let { contents } = opened.value;
        const lookup = await readStoredProject(contents.project.id);
        const copy = lookup.found?.copy ?? null;
        if (lookup.found && copy && (await browserHasNewerWork(copy, opened.value))) {
          const choice = await askNewerWork({
            title: displayTitle(copy.contents),
            fileSavedAt: opened.value.savedAt,
            browserChangedAt: copy.updatedAt,
          });
          if (choice === "browser") {
            // Carry on with the newer work; the next Save writes it to the file just opened.
            showStored({ ...lookup.found, target: picked.value.target }, false);
            if (picked.value.target.kind === "handle") {
              await rememberFileHandle(db, copy.projectId, picked.value.target.handle);
            }
            setFile({ name: picked.value.target.name, savedAt: opened.value.savedAt, changed: true, busy: true });
            setNotice(null);
            await rememberRecent(copy.contents, now);
            return;
          }
          contents = await keepBrowserWorkAsDraft(contents, copy.contents.screenplay, now);
        }

        const stored = await storeOpenedProject(db, { ...opened.value, contents }, picked.value.target, now);
        target.current = picked.value.target;
        createdBy.current = opened.value.createdBy;
        setFile({ name: picked.value.target.name, savedAt: now, changed: false, busy: true });
        setSave({ kind: "idle" });
        show(contents, null);
        await rememberRecent(contents, now);
        const problems = opened.value.problems.join(" ");
        const storeProblem = stored.ok ? "" : fileErrorMessage(stored.error);
        const kept = contents === opened.value.contents ? "" : "The newer work from this browser is kept in Drafts.";
        setNotice([kept, problems, storeProblem].filter(Boolean).join(" ") || null);
      }),
    [askNewerWork, runExclusive, show, showStored],
  );

  const dismissNotice = useCallback(() => setNotice(null), []);

  /** Opens another project kept in this browser, for My Stories. */
  const openStored = useCallback(
    (projectId: string) =>
      runExclusive(async () => {
        // The current project is stored before another one replaces it.
        await saver.current?.flush();
        const lookup = await readStoredProject(projectId);
        if (!lookup.found) return setNotice("That script is no longer stored in this browser. Open its file instead.");
        showStored(lookup.found, false);
        setNotice(null);
        await rememberRecent(lookup.found.contents);
      }),
    [runExclusive, showStored],
  );

  /** Starts a new, empty script and opens it. */
  const createProject = useCallback(
    (options: NewProjectOptions) =>
      runExclusive(async () => {
        await saver.current?.flush();
        const now = new Date().toISOString();
        const contents = makeNewProject(options, now);
        const stored = await saveWorkingCopy(db, contents, now);
        if (!stored.ok) return setNotice(`The new script could not be stored in this browser: ${stored.error.message}`);
        showStored({ contents, copy: null, target: null }, false);
        setNotice(null);
        await rememberRecent(contents, now);
      }),
    [runExclusive, showStored],
  );

  /** Brings in a script saved by another app (Final Draft .fdx or Fountain) as a new project. */
  const importScript = useCallback(
    (picked: File) =>
      runExclusive(async () => {
        await saver.current?.flush();
        const text = await picked.text();
        // Final Draft files are XML; anything else is read as Fountain, which is plain text.
        const read = /\.fdx$/i.test(picked.name) || text.trimStart().startsWith("<") ? readFdx(text) : readFountain(text);
        if (!read.ok) return setNotice(read.error.message);
        const now = new Date().toISOString();
        const contents = makeImportedProject(read.value, picked.name.replace(/\.[^.]+$/, ""), now);
        const stored = await saveWorkingCopy(db, contents, now);
        if (!stored.ok) return setNotice(`The script could not be stored in this browser: ${stored.error.message}`);
        showStored({ contents, copy: null, target: null }, false);
        setNotice(describeImport(contents.project.title, read.value.report));
        await rememberRecent(contents, now);
      }),
    [runExclusive, showStored],
  );

  const recentProjects = useCallback(async (): Promise<StoryListItem[]> => {
    const recent = await listRecentProjects(db);
    if (!recent.ok) return [];
    return Promise.all(
      recent.value.map(async (r) => {
        const copy = await loadWorkingCopy(db, r.projectId);
        const stored = copy.ok ? copy.value : null;
        return { ...r, changedAt: stored?.updatedAt ?? null, savedToFile: stored ? !hasUnsavedChanges(stored) : false };
      }),
    );
  }, []);

  /** Gives a script a new title, whether or not it is the one open. */
  const renameStory = useCallback(
    (projectId: string, title: string) =>
      runExclusive(async () => {
        const now = new Date().toISOString();
        const start = base.current;
        if (start && start.project.id === projectId) {
          if (readOnlyRef.current) return setNotice(LOCKED_MESSAGE);
          const renamed = retitleProject({ ...start, screenplay: { ...start.screenplay, titlePage: titleRef.current } }, title, now);
          base.current = { ...start, project: renamed.project };
          titleRef.current = renamed.screenplay.titlePage;
          setTitlePageState(renamed.screenplay.titlePage);
          markChanged();
          await renameRecentProject(db, projectId, displayTitle(renamed));
          return;
        }
        const lookup = await readStoredProject(projectId);
        if (!lookup.found) return setNotice("That script is no longer stored in this browser.");
        const renamed = retitleProject(lookup.found.contents, title, now);
        const stored = await saveWorkingCopy(db, renamed, now);
        if (!stored.ok) return setNotice(`The script could not be renamed: ${stored.error.message}`);
        await renameRecentProject(db, projectId, displayTitle(renamed));
      }),
    [markChanged, runExclusive],
  );

  /** Keeps a copy of a script as a new one in My Stories. The copy is not opened. */
  const duplicateStory = useCallback(
    (projectId: string) =>
      runExclusive(async () => {
        // The open script's latest typing goes into the copy too.
        await saver.current?.flush();
        const lookup = await readStoredProject(projectId);
        if (!lookup.found) return setNotice("That script is no longer stored in this browser.");
        const now = new Date().toISOString();
        const copy = duplicateProject(lookup.found.contents, `${displayTitle(lookup.found.contents)} (copy)`, now);
        const stored = await saveWorkingCopy(db, copy, now);
        if (!stored.ok) return setNotice(`The copy could not be stored in this browser: ${stored.error.message}`);
        await rememberRecent(copy, now);
      }),
    [runExclusive],
  );

  /** Forgets a script in this browser. Never the one that is open. */
  const removeStory = useCallback(
    (projectId: string) =>
      runExclusive(async () => {
        if (base.current?.project.id === projectId) return;
        const removed = await removeStoredProject(db, projectId);
        if (!removed.ok) setNotice(`The script could not be removed: ${removed.error.message}`);
      }),
    [runExclusive],
  );

  /** Keeps the script as it is now as a draft with a name. */
  const saveNamedDraft = useCallback(
    async (name: string) => {
      if (readOnlyRef.current) return setNotice(LOCKED_MESSAGE);
      const contents = current();
      if (!contents) return;
      keepRevisions(await addCheckpoint(contents, { kind: "named", name, now: new Date().toISOString() }));
      markChanged();
    },
    [current, keepRevisions, markChanged],
  );

  const renameDraft = useCallback(
    (revisionId: string, name: string) => {
      if (readOnlyRef.current || !base.current) return;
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
        if (readOnlyRef.current) return setNotice(LOCKED_MESSAGE);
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
    /** True when another tab has this script open, so this one only shows it. */
    readOnly,
    retryLock,
    /** Set while Open waits for the writer to choose between the file and newer work. */
    newerWork,
    chooseNewerWork,
    titlePage,
    setTitlePage,
    characters,
    setCharacters,
    relationships,
    setRelationships,
    shares,
    updateShares,
    reviewComments,
    updateReviewComments,
    theme,
    changeTheme,
    deadlines,
    setDeadlines,
    clock,
    setEscalation,
    sceneMeta,
    setSceneMeta,
    setSceneNumbers,
    sequences,
    setSequences,
    pegNotes,
    changePeg,
    structureChoice,
    setStructureChoice,
    sceneLab,
    changeLabAnswer,
    changeMomentumAnswer,
    setSceneExtra,
    lineFlags,
    flagLine,
    notes,
    setNotes,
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
    openStored,
    createProject,
    importScript,
    recentProjects,
    renameStory,
    duplicateStory,
    removeStory,
    saveNow,
    /** The project as it is right now, including unsaved typing. */
    snapshot: current,
  };
}
