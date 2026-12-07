import { describe, expect, it } from "vitest";
import { PAGE_LAYOUTS } from "../../src/core/layout/pageSpec";
import { paginate } from "../../src/core/layout/paginate";
import { makeLongScript } from "../../src/features/dev/longScript";

// The page rules checked across a whole feature-length script, on both
// paper sizes. The page counts are recorded so that any change to page
// breaking shows up here and has to be approved on purpose.
const script = makeLongScript();

describe.each([
  ["us-letter", 132],
  ["a4", 123],
] as const)("filler feature script on %s", (spec, expectedPages) => {
  const layout = PAGE_LAYOUTS[spec];
  const pages = paginate(script, layout);

  it(`takes ${expectedPages} pages`, () => {
    expect(pages.length).toBe(expectedPages);
  });

  it("keeps every line inside the margins", () => {
    for (const p of pages) for (const l of p.lines) expect(l.y).toBeLessThan(layout.linesPerPage);
  });

  it("never ends a page on a heading, a cue or a parenthetical", () => {
    for (const p of pages.slice(0, -1)) {
      const last = p.lines.filter((l) => l.kind !== "more").at(-1);
      expect(["sceneHeading", "character", "parenthetical"], `page ${p.number}`).not.toContain(last?.kind);
    }
  });

  it("follows every (MORE) with the name and (CONT'D) on the next page", () => {
    for (const [i, p] of pages.entries()) {
      if (p.lines.at(-1)?.kind !== "more") continue;
      const top = pages[i + 1]?.lines[0];
      expect(top?.kind).toBe("character");
      expect(top?.text.endsWith("(CONT'D)")).toBe(true);
    }
  });

  it("keeps every element, in order", () => {
    // A repeated name with (CONT'D) belongs to the same element, so each
    // id is counted once, where it first appears.
    const seen = new Set<string>();
    for (const p of pages) for (const l of p.lines) if (l.elementId) seen.add(l.elementId);
    expect([...seen]).toEqual(script.map((e) => e.id));
  });
});
