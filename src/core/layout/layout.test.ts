import { describe, expect, it } from "vitest";
import { ELEMENT_TYPES, type ElementType, type ScreenplayElement } from "../model/screenplay";
import { layoutElement } from "./layoutElement";
import { CHARS_PER_INCH, PAGE_LAYOUTS } from "./pageSpec";
import { monospaceMeasure, wrapText } from "./wrap";

const letter = PAGE_LAYOUTS["us-letter"];
const a4 = PAGE_LAYOUTS.a4;

function el(type: ElementType, text: string): ScreenplayElement {
  return { id: "x", type, content: text ? [{ text }] : [] };
}

// 300 characters of ordinary words.
const LONG = Array.from({ length: 60 }, (_, i) => ["rain", "falls", "on", "the", "old", "jetty"][i % 6]).join(" ");

describe("page specs", () => {
  it("US Letter has 54 lines and a 6 inch text column", () => {
    expect(letter.linesPerPage).toBe(54);
    const textIn = letter.paper.widthIn - letter.margins.leftIn - letter.margins.rightIn;
    expect(textIn * CHARS_PER_INCH).toBeCloseTo(60);
  });

  it("A4 keeps the same columns and fits more lines", () => {
    expect(a4.elements).toEqual(letter.elements);
    expect(a4.linesPerPage).toBe(58);
    expect(a4.margins.rightIn).toBeGreaterThan(0.7);
  });

  it("every element fits inside the text column", () => {
    for (const type of ELEMENT_TYPES) {
      const e = letter.elements[type];
      expect(e.indent + e.width, type).toBeLessThanOrEqual(60);
    }
  });
});

describe("wrapping", () => {
  it("never makes a line wider than asked", () => {
    for (const width of [10, 23, 35, 60]) {
      for (const line of wrapText(LONG, width)) {
        expect(monospaceMeasure(line)).toBeLessThanOrEqual(width);
      }
    }
  });

  it("keeps all words, in order", () => {
    expect(wrapText(LONG, 35).join(" ")).toBe(LONG);
  });

  it("cuts a word longer than the line", () => {
    expect(wrapText("a".repeat(25), 10)).toEqual(["a".repeat(10), "a".repeat(10), "a".repeat(5)]);
  });

  it("gives one empty line for empty text", () => {
    expect(wrapText("", 60)).toEqual([""]);
  });

  it("counts a Malayalam conjunct as one column, not several code points", () => {
    expect(monospaceMeasure("ക്ഷ")).toBe(1);
  });

  it("counts the same with the quick path for plain English as with the full count", () => {
    expect(monospaceMeasure("INT. FERRY - CONTINUOUS")).toBe(23);
    // Accents and combining marks are not plain ASCII, so they take the full count.
    expect(monospaceMeasure("café")).toBe(4);
    expect(monospaceMeasure("cafe\u0301")).toBe(4);
    expect(monospaceMeasure("Hi ക്ഷ")).toBe(4);
  });
});

describe("element layout", () => {
  it.each([
    ["action", 60],
    ["sceneHeading", 60],
    ["character", 38],
    ["dialogue", 35],
    ["parenthetical", 23],
    ["transition", 60],
    ["shot", 60],
  ] as const)("%s wraps at %i characters", (type, width) => {
    const out = layoutElement(el(type, LONG), letter);
    expect(Math.max(...out.lines.map(monospaceMeasure))).toBeLessThanOrEqual(width);
    expect(monospaceMeasure(out.lines[0] ?? "")).toBeGreaterThan(width - 7);
  });

  it("puts scene headings, cues and transitions in capitals, and leaves dialogue alone", () => {
    expect(layoutElement(el("sceneHeading", "int. house - day"), letter).lines).toEqual(["INT. HOUSE - DAY"]);
    expect(layoutElement(el("character", "Meera"), letter).lines).toEqual(["MEERA"]);
    expect(layoutElement(el("transition", "cut to:"), letter).lines).toEqual(["CUT TO:"]);
    expect(layoutElement(el("dialogue", "Hello there."), letter).lines).toEqual(["Hello there."]);
  });

  it("a typical dialogue speech of 100 characters takes 3 lines", () => {
    const speech = "I told you already. I am not going back there, not tonight and not tomorrow, whatever they say.";
    expect(layoutElement(el("dialogue", speech), letter).lines).toHaveLength(3);
  });
});
