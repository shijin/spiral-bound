import { describe, expect, it } from "vitest";
import { STRUCTURE_ENTRY, readSequences, writeSequences } from "../../editor/scenes/sequences";
import {
  actAt,
  actBands,
  changePegNote,
  isPegSheet,
  pegsFromRows,
  percentAt,
  pinnedPercents,
  readPegNotes,
  timelinePositions,
  writePegNotes,
} from "./tentPegs";

// Made-up pegs only. The mentor's real structure must never be committed.
const cells = (...texts: string[]) => texts.map((text) => ({ text }));
const ROWS = [
  cells("Peg", "Act", "Position %", "Meaning", "Glossary terms"),
  cells("First Lantern", "Act 1", "0", "Where the light first shows.", "Lantern, Wick"),
  cells("Door Shuts", "1", "25%", "No way back."),
  cells("Half Way", "2a", "50", "The middle turn."),
  cells("Low Tide", "2B", "75", "Everything is lost."),
  cells("Last Lantern", "3", "100", "The light again."),
  cells("No act", "", "40", "Skipped."),
];
const PEGS = pegsFromRows(ROWS);
const NOW = "2026-12-08T08:00:00.000Z";

describe("reading the tent peg sheet", () => {
  it("finds the sheet by its Peg header", () => {
    expect(isPegSheet(ROWS)).toBe(true);
    expect(isPegSheet([cells("Term", "Meaning")])).toBe(false);
  });

  it("reads name, act, position, meaning and glossary terms, in the sheet's order", () => {
    expect(PEGS.map((p) => [p.name, p.act, p.position])).toEqual([
      ["First Lantern", "1", 0],
      ["Door Shuts", "1", 25],
      ["Half Way", "2A", 50],
      ["Low Tide", "2B", 75],
      ["Last Lantern", "3", 100],
    ]);
    expect(PEGS[0]!.terms).toEqual(["Lantern", "Wick"]);
    expect(PEGS[1]!.terms).toEqual([]);
  });

  it("reads Excel percentages stored as fractions", () => {
    const pegs = pegsFromRows([cells("Peg", "Act", "Position"), cells("A", "1", "0"), cells("B", "2A", "0.5")]);
    expect(pegs.map((p) => p.position)).toEqual([0, 50]);
  });
});

describe("where things fall", () => {
  it("turns a page into a share of the script", () => {
    expect(percentAt(1, 100)).toBe(0);
    expect(percentAt(26, 100)).toBe(25);
    expect(percentAt(5, 1)).toBe(0);
  });

  const none = new Map<string, number | null>();

  it("draws the pegs in the guide's shape before any is pinned", () => {
    expect(timelinePositions(PEGS, none)).toEqual([0, 25, 50, 75, 100]);
  });

  it("puts pinned pegs where their scenes fall, and spaces the rest in order between them", () => {
    // The writer's Door Shuts comes late, at 40%: the pegs keep their order, not their percentages.
    const at = timelinePositions(PEGS, new Map([["Door Shuts", 40]]));
    expect(at).toEqual([0, 40, 60, 80, 100]);
  });

  it("ends each act at its last peg, wherever the writer put it", () => {
    const at = timelinePositions(PEGS, new Map([["Door Shuts", 40], ["Half Way", 62]]));
    const bands = actBands(PEGS, at);
    expect(bands).toEqual([
      { act: "1", from: 0, to: 40 },
      { act: "2A", from: 40, to: 62 },
      { act: "2B", from: 62, to: 81 },
      { act: "3", from: 81, to: 100 },
    ]);
    expect(actAt(30, bands)).toBe("1");
    expect(actAt(45, bands)).toBe("2A");
    expect(actAt(70, bands)).toBe("2B");
    expect(actAt(95, bands)).toBe("3");
  });

  it("finds how far through the script each pinned peg is", () => {
    const notes = changePegNote([], "Half Way", { sceneId: "s5" }, NOW);
    const pinned = pinnedPercents(PEGS, notes, (id) => (id === "s5" ? 51 : undefined), 100);
    expect(pinned.get("Half Way")).toBe(50);
    expect(pinned.get("Door Shuts")).toBeNull();
  });

  it("spreads pegs evenly when the sheet gives no positions", () => {
    const pegs = pegsFromRows([cells("Peg", "Act"), cells("A", "1"), cells("B", "2A"), cells("C", "3")]);
    expect(pegs.map((p) => p.position)).toEqual([0, 50, 100]);
  });
});

describe("the writer's pegs", () => {
  it("makes a note on first use and removes it when emptied", () => {
    const one = changePegNote([], "Door Shuts", { outline: "She burns the letter." }, NOW);
    expect(one).toHaveLength(1);
    expect(one[0]).toMatchObject({ kind: "tentPeg", peg: "Door Shuts", outline: "She burns the letter.", sceneId: null });
    expect(changePegNote(one, "door shuts", { outline: "" }, NOW)).toEqual([]);
  });

  it("lets a scene hold one peg only", () => {
    let notes = changePegNote([], "Door Shuts", { sceneId: "s1", outline: "x" }, NOW);
    notes = changePegNote(notes, "Half Way", { sceneId: "s1" }, NOW);
    expect(notes.find((n) => n.peg === "Door Shuts")).toMatchObject({ sceneId: null, outline: "x" });
    expect(notes.find((n) => n.peg === "Half Way")).toMatchObject({ sceneId: "s1" });
  });

  it("shares story/structure.json with sequences without losing either", () => {
    const pegs = changePegNote([], "Half Way", { sceneId: "s9" }, NOW);
    let entries: Map<string, unknown> = writePegNotes(new Map(), pegs);
    entries = writeSequences(entries, [
      { id: "q1", kind: "sequence", name: "Escape", startSceneId: "s2", color: null, createdAt: NOW, updatedAt: NOW },
    ]);
    expect(readPegNotes(entries)).toEqual(pegs);
    expect(readSequences(entries).map((s) => s.name)).toEqual(["Escape"]);
    entries = writePegNotes(entries, []);
    expect(readSequences(entries)).toHaveLength(1);
    expect((entries.get(STRUCTURE_ENTRY) as { items: unknown[] }).items).toHaveLength(1);
  });
});
