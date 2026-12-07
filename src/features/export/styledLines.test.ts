import { describe, expect, it } from "vitest";
import { PAGE_LAYOUTS } from "../../core/layout/pageSpec";
import { paginate } from "../../core/layout/paginate";
import type { ScreenplayElement } from "../../core/model/screenplay";
import { makeLineStyler } from "./styledLines";

const layout = PAGE_LAYOUTS["us-letter"];

function stylesFor(elements: ScreenplayElement[]) {
  const style = makeLineStyler(elements, layout);
  return paginate(elements, layout).flatMap((p) => p.lines.map(style));
}

describe("makeLineStyler", () => {
  it("returns plain text when nothing is styled", () => {
    const lines = stylesFor([{ id: "a", type: "action", content: [{ text: "Rain on the roof." }] }]);
    expect(lines).toEqual([[{ text: "Rain on the roof.", marks: [] }]]);
  });

  it("keeps bold and italic on the right words", () => {
    const lines = stylesFor([
      {
        id: "a",
        type: "action",
        content: [{ text: "She " }, { text: "never", marks: ["bold"] }, { text: " looks " }, { text: "back", marks: ["italic"] }, { text: "." }],
      },
    ]);
    expect(lines).toEqual([
      [
        { text: "She ", marks: [] },
        { text: "never", marks: ["bold"] },
        { text: " looks ", marks: [] },
        { text: "back", marks: ["italic"] },
        { text: ".", marks: [] },
      ],
    ]);
  });

  it("follows the styles across a wrapped line", () => {
    const words = Array.from({ length: 20 }, (_, i) => `word${i}`).join(" ");
    const lines = stylesFor([{ id: "a", type: "action", content: [{ text: words, marks: ["underline"] }] }]);
    expect(lines.length).toBeGreaterThan(1);
    for (const line of lines) expect(line).toEqual([{ text: expect.any(String), marks: ["underline"] }]);
  });

  it("applies capitals the way the page does", () => {
    const lines = stylesFor([
      { id: "h", type: "sceneHeading", content: [{ text: "int. " }, { text: "house", marks: ["bold"] }, { text: " - day" }] },
    ]);
    expect(lines[0]).toEqual([
      { text: "INT. ", marks: [] },
      { text: "HOUSE", marks: ["bold"] },
      { text: " - DAY", marks: [] },
    ]);
  });
});
