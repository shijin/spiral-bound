import { useCallback, useEffect, useState } from "react";
import { openDatabase, type StoredGlossary } from "../../platform/storage/db";
import type { StructureTemplate } from "../structure/templates";
import { readGlossaryFile, type Glossary } from "./glossary";

// The glossary lives in the browser's storage, apart from any script, so it
// is loaded once and is there for every script after that.

const db = openDatabase();

/** The stored templates. A glossary kept by an older version had one peg sheet, with no name. */
function storedTemplates(stored: StoredGlossary): { templates?: StructureTemplate[] } {
  if (stored.templates?.length) {
    return { templates: stored.templates.map((t) => ({ name: t.name, source: "mentor", pegs: t.pegs })) };
  }
  return stored.pegs?.length ? { templates: [{ name: "Tent Pegs", source: "mentor", pegs: stored.pegs }] } : {};
}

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
              ...storedTemplates(stored),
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
          ...(glossary.templates
            ? {
                templates: glossary.templates.map((t) => ({
                  name: t.name,
                  pegs: t.pegs.map((p) => ({ ...p, terms: [...p.terms] })),
                })),
              }
            : {}),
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
