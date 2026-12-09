import { describe, expect, it } from "vitest";
import type { SceneCard } from "../../editor/scenes/sceneList";
import { filterRows, flaggedLinesByScene, overviewRows, sectionCounts } from "./overview";
import { LAB_SECTIONS, changeAnswer, changeMomentum } from "./sceneLab";

const NOW = "2026-12-09T10:00:00.000Z";

function card(id: string, number: string, index: number): SceneCard {
  return { id, index, number, heading: `SCENE ${number}`, summary: "", place: "int" };
}

const CARDS = [card("s1", "1", 0), card("s2", "2", 3), card("s3", "3", 5)];

describe("scene lab overview", () => {
  it("counts flagged lines per scene, leaving out lines before the first scene", () => {
    const elements = [
      { id: "pre", type: "action" },
      { id: "s1", type: "sceneHeading" },
      { id: "a", type: "dialogue" },
      { id: "b", type: "dialogue" },
      { id: "s2", type: "sceneHeading" },
      { id: "c", type: "action" },
    ] as const;
    const flags = new Map<string, readonly string[]>([
      ["pre", ["want"]],
      ["a", ["want", "subtext"]],
      ["b", []],
      ["c", ["removable"]],
    ]);
    expect(flaggedLinesByScene(elements, flags)).toEqual(
      new Map([
        ["s1", 1],
        ["s2", 1],
      ]),
    );
  });

  it("gathers each scene's sections, values, momentum and flags in script order", () => {
    let lab = changeAnswer(new Map(), "s2", "acr.action", "Hide the bag", NOW);
    lab = changeAnswer(lab, "s2", "value.opens", "Trust", NOW);
    lab = changeAnswer(lab, "s2", "value.opens.charge", "+", NOW);
    lab = changeAnswer(lab, "s2", "value.closes.charge", "-", NOW);
    lab = changeMomentum(lab, "s2", "meera", "carriesIn", "Her father's debt", NOW);
    lab = changeMomentum(lab, "s2", "Arjun", "carriesIn", "  ", NOW);
    const rows = overviewRows(CARDS, lab, new Map([["s2", 3]]));

    expect(rows.map((r) => r.card.id)).toEqual(["s1", "s2", "s3"]);
    expect(rows[0]!.count).toBe(0);
    expect(rows[0]!.opens).toEqual({ text: "", charge: "" });
    const s2 = rows[1]!;
    expect(s2.started).toHaveLength(LAB_SECTIONS.length);
    expect(s2.started[LAB_SECTIONS.findIndex((s) => s.id === "acr")]).toBe(true);
    expect(s2.started[LAB_SECTIONS.findIndex((s) => s.id === "momentum")]).toBe(true);
    expect(s2.count).toBe(3);
    expect(s2.opens).toEqual({ text: "Trust", charge: "+" });
    expect(s2.closes).toEqual({ text: "", charge: "-" });
    expect(s2.momentum).toEqual(["MEERA"]);
    expect(s2.flaggedLines).toBe(3);
  });

  it("filters by started or not, and counts each section across scenes", () => {
    let lab = changeAnswer(new Map(), "s1", "acr.action", "Run", NOW);
    lab = changeAnswer(lab, "s3", "acr.conflict", "The guard", NOW);
    lab = changeAnswer(lab, "s3", "elle.enter", "Mid-argument", NOW);
    const rows = overviewRows(CARDS, lab, new Map());
    expect(filterRows(rows, "all")).toHaveLength(3);
    expect(filterRows(rows, "started").map((r) => r.card.id)).toEqual(["s1", "s3"]);
    expect(filterRows(rows, "notStarted").map((r) => r.card.id)).toEqual(["s2"]);
    const counts = sectionCounts(rows);
    expect(counts[LAB_SECTIONS.findIndex((s) => s.id === "acr")]).toBe(2);
    expect(counts[LAB_SECTIONS.findIndex((s) => s.id === "elle")]).toBe(1);
    expect(counts[LAB_SECTIONS.findIndex((s) => s.id === "value")]).toBe(0);
  });
});
