import { useCallback, useEffect, useRef, useState } from "react";
import type { ProjectContents } from "../../core/format/write";
import type { ScreenplayElement, TitlePage } from "../../core/model/screenplay";
import { openDatabase } from "../../platform/storage/db";
import { requestPersistentStorage } from "../../platform/storage/persist";
import { hasUnsavedChanges, loadWorkingCopy, saveWorkingCopy } from "../../platform/storage/workingCopy";
import { Autosaver } from "./autosaver";

// Keeps the open project safe in the browser's own storage as the writer
// works, and brings it back after a crash, a closed tab or a power cut.
// Saving to a real file on disk is separate and comes in P1.15.

const db = openDatabase();

export type SaveState =
  | { kind: "idle" }
  | { kind: "saving" }
  | { kind: "saved"; at: string }
  | { kind: "failed"; message: string };

export type ProjectState =
  | { status: "loading" }
  | {
      status: "ready";
      contents: ProjectContents;
      /** When the restored work was last saved, if it was never saved to a file. */
      restoredFrom: string | null;
    };

export function useProject(makeNew: () => ProjectContents) {
  const [state, setState] = useState<ProjectState>({ status: "loading" });
  const [save, setSave] = useState<SaveState>({ kind: "idle" });
  const [titlePage, setTitlePageState] = useState<TitlePage>({ authors: [] });

  // The latest pieces, read only when a save actually happens.
  const base = useRef<ProjectContents | null>(null);
  const readElements = useRef<(() => ScreenplayElement[]) | null>(null);
  const titleRef = useRef<TitlePage>(titlePage);

  const saver = useRef<Autosaver | null>(null);

  // Load once: the saved working copy if there is one, otherwise a new project.
  const [makeNewOnce] = useState(() => makeNew);
  useEffect(() => {
    let cancelled = false;
    void requestPersistentStorage();
    const fresh = makeNewOnce();
    void loadWorkingCopy(db, fresh.project.id).then((result) => {
      if (cancelled) return;
      const copy = result.ok ? result.value : null;
      const contents = copy?.contents ?? fresh;
      base.current = contents;
      titleRef.current = contents.screenplay.titlePage;
      setTitlePageState(contents.screenplay.titlePage);
      setState({
        status: "ready",
        contents,
        restoredFrom: copy && hasUnsavedChanges(copy) ? copy.updatedAt : null,
      });
      if (!result.ok) setSave({ kind: "failed", message: result.error.message });
    });
    return () => {
      cancelled = true;
    };
  }, [makeNewOnce]);

  // The autosaver, and saving straight away when the tab is hidden or closed.
  useEffect(() => {
    const autosaver = new Autosaver(async () => {
      const start = base.current;
      if (!start) return;
      const contents: ProjectContents = {
        ...start,
        screenplay: {
          ...start.screenplay,
          titlePage: titleRef.current,
          elements: readElements.current ? readElements.current() : start.screenplay.elements,
        },
      };
      setSave({ kind: "saving" });
      const now = new Date().toISOString();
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
  }, []);

  /** Give to ScriptEditor's onDocChange. */
  const onDocChange = useCallback((read: () => ScreenplayElement[]) => {
    readElements.current = read;
    saver.current?.changed();
  }, []);

  const setTitlePage = useCallback((next: TitlePage) => {
    titleRef.current = next;
    setTitlePageState(next);
    saver.current?.changed();
  }, []);

  const dismissRestored = useCallback(() => {
    setState((s) => (s.status === "ready" ? { ...s, restoredFrom: null } : s));
  }, []);

  return { state, save, titlePage, setTitlePage, onDocChange, dismissRestored };
}
