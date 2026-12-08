import { useCallback, useEffect, useState } from "react";
import { openDatabase } from "../../platform/storage/db";
import { readGlossaryFile, type Glossary } from "./glossary";

// The glossary lives in the browser's storage, apart from any script, so it
// is loaded once and is there for every script after that.

const db = openDatabase();

export type GlossaryState =
  | { status: "loading" }
  | { status: "ready"; glossary: Glossary | null; error: string | null };

export function useGlossary() {
  const [state, setState] = useState<GlossaryState>({ status: "loading" });

  useEffect(() => {
    let cancelled = false;
    db.glossary
      .get("main")
      .then((stored) => {
        if (cancelled) return;
        const glossary: Glossary | null = stored
          ? {
              terms: stored.terms,
              fileName: stored.fileName,
              loadedAt: stored.loadedAt,
              ...(stored.pegs?.length ? { pegs: stored.pegs } : {}),
            }
          : null;
        setState({ status: "ready", glossary, error: null });
      })
      .catch(() => {
        if (!cancelled) setState({ status: "ready", glossary: null, error: "The glossary could not be read from this browser." });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const current = state.status === "ready" ? state.glossary : null;

  const load = useCallback(
    async (file: File) => {
      const read = readGlossaryFile(file.name, new Uint8Array(await file.arrayBuffer()), new Date().toISOString());
      if (!read.ok) return setState({ status: "ready", glossary: current, error: read.error.message });
      const glossary = read.value;
      try {
        await db.glossary.put({
          id: "main",
          fileName: glossary.fileName,
          loadedAt: glossary.loadedAt,
          terms: [...glossary.terms],
          ...(glossary.pegs ? { pegs: glossary.pegs.map((p) => ({ ...p, terms: [...p.terms] })) } : {}),
        });
        setState({ status: "ready", glossary, error: null });
      } catch {
        setState({ status: "ready", glossary, error: "The glossary is shown, but this browser could not keep it for next time." });
      }
    },
    [current],
  );

  const remove = useCallback(async () => {
    await db.glossary.delete("main").catch(() => undefined);
    setState({ status: "ready", glossary: null, error: null });
  }, []);

  return { state, glossary: current, load, remove };
}
