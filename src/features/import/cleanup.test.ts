import { describe, expect, it } from "vitest";
import { cleanUpImport, looksLikeHeading, tidyRuns, type ImportedLine } from "./cleanup";

function line(type: ImportedLine["type"], text: string): ImportedLine {
  return { type, content: [{ text }] };
}

describe("looksLikeHeading", () => {
  it.each([
    "INT. HOUSE - DAY",
    "EXT. ROAD – NIGHT",
    "INT./EXT. CAR - DAY",
    "I/E CAR - DAY",
    "2. EXT. KOCHI CITY – MORNING",
    "13.    EXT. LANE – AFTERNOON",
    "11A. FLASHBACK – INT. BABU'S HOUSE",
    "FLASHBACK – INT. OLD HOUSE – EVENING",
  ])("sees %s as a heading", (text) => expect(looksLikeHeading(text)).toBe(true));

  it.each(["Interior lights flicker.", "INTERCUT WITH:", "FLASHBACK:", "BACK TO PRESENT:", "int. house - day", "2 cups of tea."])(
    "leaves %s alone",
    (text) => expect(looksLikeHeading(text)).toBe(false),
  );
});

describe("tidyRuns", () => {
  it("joins runs with the same marks and trims the ends", () => {
    expect(tidyRuns([{ text: "  Hello" }, { text: " there\t" }, { text: "!", marks: ["bold"] }, { text: "  " }])).toEqual([
      { text: "Hello there " },
      { text: "!", marks: ["bold"] },
    ]);
  });
});

describe("cleanUpImport", () => {
  it("turns headings typed as action into scene headings and drops empty lines", () => {
    const { lines, report } = cleanUpImport([line("action", "INT. HOUSE - DAY"), line("action", "  "), line("action", "Rain.")], "lock");
    expect(lines.map((l) => l.type)).toEqual(["sceneHeading", "action"]);
    expect(report.headingsFromAction).toBe(1);
  });

  it("removes a colon after a character name", () => {
    const { lines, report } = cleanUpImport([line("character", "ARJUN:")], "lock");
    expect(lines[0]?.content).toEqual([{ text: "ARJUN" }]);
    expect(report.cuesFixed).toBe(1);
  });

  it("moves typed numbers out of the heading, even across bold runs", () => {
    const heading: ImportedLine = {
      type: "action",
      content: [{ text: "1.", marks: ["bold"] }, { text: " " }, { text: "INT. BEDROOM - NIGHT", marks: ["bold"] }],
    };
    const { lines } = cleanUpImport([heading], "lock");
    expect(lines[0]).toEqual({ type: "sceneHeading", content: [{ text: "INT. BEDROOM - NIGHT", marks: ["bold"] }], sceneNumber: "1" });
  });

  it("gives unnumbered and repeated headings a letter after the scene before", () => {
    const { lines, report } = cleanUpImport(
      [
        line("sceneHeading", "1. INT. A - DAY"),
        line("sceneHeading", "INT. B - DAY"),
        line("sceneHeading", "2. INT. C - DAY"),
        line("sceneHeading", "2. INT. D - DAY"),
        line("sceneHeading", "INT. E - DAY"),
        line("sceneHeading", "2B: INT. F - DAY"),
      ],
      "lock",
    );
    expect(lines.map((l) => l.sceneNumber)).toEqual(["1", "1A", "2", "2A", "2C", "2B"]);
    expect(lines[4]?.content).toEqual([{ text: "INT. E - DAY" }]);
    expect(report.numbersAdded).toHaveLength(3);
  });

  it("numbers nothing when no heading had a number", () => {
    const { lines } = cleanUpImport([line("sceneHeading", "INT. A - DAY"), line("sceneHeading", "INT. B - DAY")], "lock");
    expect(lines.every((l) => l.sceneNumber === undefined)).toBe(true);
  });

  it("can keep the typed text or remove numbers instead", () => {
    const typed = [line("sceneHeading", "2. INT. A - DAY")];
    expect(cleanUpImport(typed, "keep-text").lines[0]).toEqual({ type: "sceneHeading", content: [{ text: "2. INT. A - DAY" }] });
    expect(cleanUpImport(typed, "renumber").lines[0]).toEqual({ type: "sceneHeading", content: [{ text: "INT. A - DAY" }] });
  });
});
