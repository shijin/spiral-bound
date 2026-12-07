import { readFileSync } from "node:fs";
import * as fontkit from "fontkit";
import { describe, expect, it } from "vitest";
import { makeFontMeasure, splitScripts, type ShapingFont } from "../../src/core/layout/fontMeasure";
import { monospaceMeasure, wrapText } from "../../src/core/layout/wrap";

// Indic text measured with the same TTF files the PDF will embed.

function font(file: string): ShapingFont {
  return fontkit.create(readFileSync(new URL(`../../public/fonts/${file}`, import.meta.url))) as unknown as ShapingFont;
}

const measure = makeFontMeasure({
  malayalam: font("NotoSansMalayalam-Regular.ttf"),
  tamil: font("NotoSansTamil-Regular.ttf"),
  devanagari: font("NotoSansDevanagari-Regular.ttf"),
});

// Sample lines supplied for the project, with the hard conjuncts in them.
const SAMPLES: Record<string, string[]> = {
  malayalam: [
    "ക്ഷമിക്കണം, ഞാൻ പറഞ്ഞത് നീ തെറ്റിദ്ധരിച്ചു.",
    "അവൻ വന്നപ്പോൾ എല്ലാവരും നിശ്ശബ്ദരായിരുന്നു.",
    "സത്യം മറച്ചുവെച്ചാൽ പ്രശ്നം കൂടും.",
    "ഈ ക്ഷണക്കത്ത് ആരാണ് അയച്ചത്?",
  ],
  tamil: [
    "நேற்று நடந்ததை நீ மறந்துவிட்டாயா?",
    "இந்தக் கேள்விக்கு இப்போது பதில் சொல்ல முடியாது.",
    "அந்தப் பழைய ஆவணத்தில் என்ன எழுதப்பட்டுள்ளது?",
    "க்ஷேத்திரத்தில் நடந்த சம்பவம் யாருக்கும் தெரியாது.",
  ],
  hindi: [
    "क्षमा करना, मैंने तुम्हारी बात गलत समझी।",
    "उस पुराने दस्तावेज़ में क्या लिखा है?",
    "श्रद्धा रखो, सच एक दिन सामने आएगा।",
    "यह त्रुटि फिर मत दोहराना; निर्णय सोचकर लेना।",
  ],
};
const ALL = Object.values(SAMPLES).flat();

describe("measuring with real fonts", () => {
  it("counts Latin text as exactly one column a character", () => {
    expect(measure("x".repeat(60))).toBe(60);
    expect(measure("I told you already.")).toBe(19);
  });

  it("splits mixed lines into runs per script, keeping joiners with their letters", () => {
    expect(splitScripts("ARJUN: ക്ഷമ!").map((r) => r.script)).toEqual(["latin", "malayalam", "latin"]);
    expect(splitScripts("ന്‍").map((r) => r.script)).toEqual(["malayalam"]);
  });

  it("gives every sample line a sensible width", () => {
    for (const line of ALL) {
      const cols = measure(line);
      expect(cols, line).toBeGreaterThan(5);
      expect(cols, line).toBeLessThan(80);
    }
  });

  it("never wraps a dialogue line wider than 35 columns", () => {
    const speech = ALL.join(" ");
    for (const line of wrapText(speech, 35, measure)) {
      expect(measure(line), line).toBeLessThanOrEqual(35);
    }
  });

  it("reports how often counting letters would have wrapped differently", () => {
    const speeches = Object.values(SAMPLES).map((lines) => [...lines, ...lines].join(" "));
    let differ = 0;
    for (const s of speeches) {
      const byFont = wrapText(s, 35, measure).length;
      const byCount = wrapText(s, 35, monospaceMeasure).length;
      if (byFont !== byCount) differ++;
    }
    console.info(`Indic wrapping: ${differ} of ${speeches.length} speeches wrap differently when measured with the real fonts.`);
    expect(differ).toBeGreaterThanOrEqual(0);
  });
});
