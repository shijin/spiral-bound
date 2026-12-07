import { describe, expect, it } from "vitest";
import { listScenes, sceneAt, type ElementLine } from "./sceneList";

let n = 0;
function line(type: ElementLine["type"], text: string, sceneNumber: string | null = null): ElementLine {
  n++;
  return { id: `e${n}`, type, text, sceneNumber };
}

describe("listScenes", () => {
  const lines = [
    line("transition", "FADE IN:"),
    line("sceneHeading", "ext. jetty - night"),
    line("character", "MEERA"),
    line("action", "   "),
    line("action", "Rain hammers the boards."),
    line("action", "A second line."),
    line("sceneHeading", "INT. FERRY - CONTINUOUS", "7"),
    line("sceneHeading", ""),
    line("sceneHeading", "INT./EXT. CAR - DAY"),
  ];
  const cards = listScenes(lines, new Map([["e2", 1], ["e7", 3]]));

  it("makes one card per heading, numbered like the PDF", () => {
    expect(cards.map((c) => c.number)).toEqual(["1", "7", "8", "9"]);
    expect(cards.map((c) => c.page)).toEqual([1, 3, undefined, undefined]);
  });

  it("shows the heading in capitals and the first action line", () => {
    expect(cards[0]).toMatchObject({ heading: "EXT. JETTY - NIGHT", summary: "Rain hammers the boards.", place: "ext" });
    expect(cards[1]).toMatchObject({ summary: "", place: "int" });
    expect(cards[2]?.heading).toBe("New scene");
    expect(cards[3]?.place).toBe("other");
  });

  it("shortens long first lines", () => {
    const long = listScenes([line("sceneHeading", "INT. A - DAY"), line("action", "word ".repeat(60))]);
    expect(long[0]?.summary.length).toBeLessThanOrEqual(140);
    expect(long[0]?.summary.endsWith("…")).toBe(true);
  });

  it("finds the scene an element belongs to", () => {
    expect(sceneAt(cards, 0)).toBeUndefined();
    expect(sceneAt(cards, 5)?.number).toBe("1");
    expect(sceneAt(cards, 6)?.number).toBe("7");
    expect(sceneAt(cards, 99)?.number).toBe("9");
  });
});
