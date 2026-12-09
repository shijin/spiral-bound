import type { ScreenplayElement } from "../../core/model/screenplay";
import type { SceneCard } from "../../editor/scenes/sceneList";
import { CHARGE_SUFFIX, LAB_SECTIONS, sceneProgress, type Charge, type LabSection, type SceneLabEntry } from "./sceneLab";

// The Scene Lab across the whole script: what the writer has noted for each
// scene, side by side. It only gathers the writer's own answers. It counts,
// it never scores, ranks or judges a scene.

/** A value a scene opens or closes on, as the writer wrote it. */
export type ValueNote = { readonly text: string; readonly charge: Charge };

export type OverviewRow = {
  readonly card: SceneCard;
  /** For each section, in order: has the writer started on it. */
  readonly started: readonly boolean[];
  readonly count: number;
  readonly opens: ValueNote;
  readonly closes: ValueNote;
  /** Characters the writer has noted momentum for, in this scene. */
  readonly momentum: readonly string[];
  /** Lines in the scene that carry at least one flag. */
  readonly flaggedLines: number;
};

export type OverviewFilter = "all" | "started" | "notStarted";

function valueNote(entry: SceneLabEntry | undefined, key: string): ValueNote {
  const answers = entry?.answers ?? {};
  const charge = answers[key + CHARGE_SUFFIX];
  return { text: answers[key]?.trim() ?? "", charge: charge === "+" || charge === "-" ? charge : "" };
}

/** How many flagged lines each scene holds, by the scene heading's id. Lines before the first scene are left out. */
export function flaggedLinesByScene(
  elements: readonly Pick<ScreenplayElement, "id" | "type">[],
  lineFlags: ReadonlyMap<string, readonly string[]>,
): Map<string, number> {
  const counts = new Map<string, number>();
  let scene: string | null = null;
  for (const element of elements) {
    if (element.type === "sceneHeading") {
      scene = element.id;
      continue;
    }
    if (scene && (lineFlags.get(element.id)?.length ?? 0) > 0) counts.set(scene, (counts.get(scene) ?? 0) + 1);
  }
  return counts;
}

/** One row for each scene, in script order. */
export function overviewRows(
  cards: readonly SceneCard[],
  lab: ReadonlyMap<string, SceneLabEntry>,
  flagged: ReadonlyMap<string, number>,
  sections: readonly LabSection[] = LAB_SECTIONS,
): OverviewRow[] {
  return cards.map((card) => {
    const entry = lab.get(card.id);
    const progress = sceneProgress(entry, sections);
    const momentum = Object.entries(entry?.momentum ?? {})
      .filter(([, answers]) => Object.values(answers).some((v) => v.trim() !== ""))
      .map(([name]) => name);
    return {
      card,
      started: progress.started,
      count: progress.count,
      opens: valueNote(entry, "value.opens"),
      closes: valueNote(entry, "value.closes"),
      momentum,
      flaggedLines: flagged.get(card.id) ?? 0,
    };
  });
}

export function filterRows(rows: readonly OverviewRow[], filter: OverviewFilter): OverviewRow[] {
  if (filter === "started") return rows.filter((r) => r.count > 0);
  if (filter === "notStarted") return rows.filter((r) => r.count === 0);
  return [...rows];
}

/** For each section, in how many scenes the writer has started on it. */
export function sectionCounts(rows: readonly OverviewRow[], sections: readonly LabSection[] = LAB_SECTIONS): number[] {
  return sections.map((_, i) => rows.filter((r) => r.started[i]).length);
}
