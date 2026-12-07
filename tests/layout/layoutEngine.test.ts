import { readFileSync } from "node:fs";
import * as fontkit from "fontkit";
import { describe, expect, it } from "vitest";
import type { ShapingFont } from "../../src/core/layout/fontMeasure";
import { makeLongScript } from "../../src/features/dev/longScript";
import { createLayoutEngine } from "../../src/workers/layoutEngine";

function font(file: string): ShapingFont {
  return fontkit.create(readFileSync(new URL(`../../public/fonts/${file}`, import.meta.url))) as ShapingFont;
}

const request = {
  id: 7,
  elements: makeLongScript(),
  spec: "us-letter" as const,
  showMoreContinued: true,
  sceneNumbers: false,
};

describe("layout worker engine", () => {
  it("lays out the filler script with real fonts, answering the same request id", () => {
    const run = createLayoutEngine({
      malayalam: font("NotoSansMalayalam-Regular.ttf"),
      tamil: font("NotoSansTamil-Regular.ttf"),
      devanagari: font("NotoSansDevanagari-Regular.ttf"),
    });
    const result = run(request);
    expect(result.id).toBe(7);
    expect(result.measuredWithFonts).toBe(true);
    // Measured Indic lines are wider than their letter count, so more pages.
    expect(result.pages.length).toBe(135);
  });

  it("still works by counting letters if the fonts are missing", () => {
    const result = createLayoutEngine(null)(request);
    expect(result.measuredWithFonts).toBe(false);
    expect(result.pages.length).toBe(132);
  });
});
