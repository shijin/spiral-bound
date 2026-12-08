import { describe, expect, it } from "vitest";
import { STRUCTURE_ENTRY, readSequences, writeSequences } from "../../editor/scenes/sequences";
import {
  actAt,
  actBands,
  changePegNote,
  isPegSheet,
  pegsFromRows,
  percentAt,
  placementNote,
  readPegNotes,
  writePegNotes,
  type TentPeg,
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

  it("names the act from the guide's last peg of each act", () => {
    expect(actAt(10, PEGS)).toBe("1");
    expect(actAt(25, PEGS)).toBe("1");
    expect(actAt(30, PEGS)).toBe("2A");
    expect(actAt(60, PEGS)).toBe("2B");
    expect(actAt(90, PEGS)).toBe("3");
  });

  it("gives each act a band", () => {
    expect(actBands(PEGS)).toEqual([
      { act: "1", from: 0, to: 25 },
      { act: "2A", from: 25, to: 50 },
      { act: "2B", from: 50, to: 75 },
      { act: "3", from: 75, to: 100 },
    ]);
  });

  it("notes a peg far from the guide, and stays quiet when it is close", () => {
    const peg: TentPeg = PEGS[1]!;
    expect(placementNote(peg, 28)).toBeNull();
    expect(placementNote(peg, 40)).toBe("40%, the guide puts it near 25%");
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
