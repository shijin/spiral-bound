import { describe, expect, it } from "vitest";
import type { ElementType, ScreenplayElement } from "../model/screenplay";
import { PAGE_LAYOUTS } from "./pageSpec";
import { numberScenes, paginate, type Page } from "./paginate";

const letter = PAGE_LAYOUTS["us-letter"];
let counter = 0;
function el(type: ElementType, text: string, sceneNumber?: string): ScreenplayElement {
  counter++;
  const base = { id: `e${counter}`, type, content: [{ text }] };
  return sceneNumber ? { ...base, sceneNumber } : base;
}
/** Text that wraps to exactly n lines at the given width. */
function linesOf(n: number, width: number): string {
  const word = "x".repeat(width);
  return Array.from({ length: n }, () => word).join(" ");
}
const lastLine = (p: Page) => p.lines[p.lines.length - 1];

describe("filling pages", () => {
  it("an empty script is one empty page", () => {
    expect(paginate([], letter)).toEqual([{ number: 1, lines: [] }]);
  });

  it("one-line action paragraphs with a blank line between fill 27 to a page", () => {
    const pages = paginate(Array.from({ length: 28 }, (_, i) => el("action", `Line ${i}.`)), letter);
    expect(pages).toHaveLength(2);
    expect(pages[0]?.lines).toHaveLength(27);
    expect(pages[0]?.lines.at(-1)?.y).toBe(52);
  });

  it("drops the blank line before an element at the top of a page", () => {
    const pages = paginate(Array.from({ length: 28 }, (_, i) => el("action", `Line ${i}.`)), letter);
    expect(pages[1]?.lines[0]?.y).toBe(0);
  });

  it("A4 fits more on a page than US Letter", () => {
    const script = Array.from({ length: 200 }, (_, i) => el("action", `Line ${i}.`));
    expect(paginate(script, PAGE_LAYOUTS.a4).length).toBeLessThan(paginate(script, letter).length);
  });

  it("never puts a line below the bottom margin", () => {
    const script = Array.from({ length: 120 }, (_, i) => el(i % 2 ? "action" : "character", linesOf((i % 5) + 1, 20)));
    for (const p of paginate(script, letter)) {
      for (const line of p.lines) expect(line.y).toBeLessThan(letter.linesPerPage);
    }
  });
});

describe("keeping things together", () => {
  it("never leaves a scene heading at the bottom of a page", () => {
    // 26 one-line actions fill to line 50; the heading would land on 53.
    const script = [
      ...Array.from({ length: 26 }, (_, i) => el("action", `Line ${i}.`)),
      el("sceneHeading", "INT. HOUSE - DAY"),
      el("action", linesOf(3, 60)),
    ];
    const pages = paginate(script, letter);
    expect(lastLine(pages[0] as Page)?.kind).toBe("action");
    expect(pages[1]?.lines[0]?.kind).toBe("sceneHeading");
  });

  it("never leaves a character cue alone at the bottom of a page", () => {
    // Lines 0-1, then 25 one-line actions up to line 51. The cue would land
    // on the last line, 53, with no room for its dialogue.
    const script = [
      el("action", linesOf(2, 60)),
      ...Array.from({ length: 25 }, (_, i) => el("action", `Line ${i}.`)),
      el("character", "MEERA"),
      el("dialogue", linesOf(1, 35)),
    ];
    const pages = paginate(script, letter);
    expect(lastLine(pages[0] as Page)?.kind).toBe("action");
    expect(pages[1]?.lines.map((l) => l.kind)).toEqual(["character", "dialogue"]);
  });

  it("breaks a long speech with (MORE) and (CONT'D)", () => {
    const script = [
      ...Array.from({ length: 20 }, (_, i) => el("action", `Line ${i}.`)),
      el("character", "Meera"),
      el("dialogue", linesOf(20, 35)),
    ];
    const pages = paginate(script, letter);
    const first = pages[0] as Page;
    expect(lastLine(first)?.text).toBe("(MORE)");
    expect(lastLine(first)?.y).toBe(letter.linesPerPage - 1);
    expect(pages[1]?.lines[0]?.text).toBe("MEERA (CONT'D)");
    const spoken = pages.flatMap((p) => p.lines.filter((l) => l.kind === "dialogue"));
    expect(spoken).toHaveLength(20);
  });

  it("keeps at least two lines of dialogue on each side of a break", () => {
    // Actions up to line 50, so the cue lands on 52 and one dialogue line on 53.
    const script = [
      ...Array.from({ length: 26 }, (_, i) => el("action", `Line ${i}.`)),
      el("character", "MEERA"),
      el("dialogue", linesOf(3, 35)),
    ];
    const pages = paginate(script, letter);
    // Only one dialogue line would fit, so the whole speech moves.
    expect(pages[1]?.lines.map((l) => l.kind)).toEqual(["character", "dialogue", "dialogue", "dialogue"]);
  });

  it("never ends a page on a parenthetical", () => {
    const script = [
      ...Array.from({ length: 22 }, (_, i) => el("action", `Line ${i}.`)),
      el("character", "MEERA"),
      el("dialogue", linesOf(4, 35)),
      el("parenthetical", "(quietly)"),
      el("dialogue", linesOf(6, 35)),
    ];
    for (const p of paginate(script, letter)) {
      const real = p.lines.filter((l) => l.kind !== "more");
      expect(real.at(-1)?.kind).not.toBe("parenthetical");
    }
  });

  it("counts only dialogue, not a parenthetical, towards the two lines", () => {
    // Lines 0-2, then actions up to line 48. That leaves room for the cue,
    // a parenthetical and one dialogue line before (MORE): not enough.
    const script = [
      el("action", linesOf(3, 60)),
      ...Array.from({ length: 23 }, (_, i) => el("action", `Line ${i}.`)),
      el("character", "RAVI"),
      el("parenthetical", "(quietly)"),
      el("dialogue", linesOf(4, 35)),
    ];
    const pages = paginate(script, letter);
    expect(pages[0]?.lines.some((l) => l.kind === "more")).toBe(false);
    expect(pages[1]?.lines.map((l) => l.kind).slice(0, 2)).toEqual(["character", "parenthetical"]);
  });

  it("can leave out (MORE) and (CONT'D) when they are switched off", () => {
    const script = [
      ...Array.from({ length: 20 }, (_, i) => el("action", `Line ${i}.`)),
      el("character", "MEERA"),
      el("dialogue", linesOf(20, 35)),
    ];
    const pages = paginate(script, letter, { showMoreContinued: false });
    expect(pages.flatMap((p) => p.lines).some((l) => l.kind === "more")).toBe(false);
    expect(pages[1]?.lines[0]?.text).toBe("MEERA");
  });

  it("splits a very long action paragraph across pages", () => {
    const pages = paginate([el("action", linesOf(120, 60))], letter);
    expect(pages).toHaveLength(3);
    expect(pages.flatMap((p) => p.lines)).toHaveLength(120);
  });
});

describe("scene numbers", () => {
  it("counts scenes and respects locked numbers", () => {
    const script = [
      el("sceneHeading", "INT. A - DAY"),
      el("sceneHeading", "INT. B - DAY", "2A"),
      el("sceneHeading", "INT. C - DAY"),
      el("sceneHeading", "INT. D - DAY", "10"),
      el("sceneHeading", "INT. E - DAY"),
    ];
    expect([...numberScenes(script).values()]).toEqual(["1", "2A", "3", "10", "11"]);
  });

  it("are attached to heading lines only when switched on", () => {
    const script = [el("sceneHeading", "INT. A - DAY"), el("action", "Rain.")];
    expect(paginate(script, letter)[0]?.lines[0]?.sceneNumber).toBeUndefined();
    expect(paginate(script, letter, { sceneNumbers: true })[0]?.lines[0]?.sceneNumber).toBe("1");
  });
});
