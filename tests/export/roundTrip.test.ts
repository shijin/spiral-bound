// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import type { Screenplay, ScreenplayElement } from "../../src/core/model/screenplay";
import { makeLongScript } from "../../src/features/dev/longScript";
import { writeFdx } from "../../src/features/export/fdxWrite";
import { writeFountain } from "../../src/features/export/fountainWrite";
import { readFdx } from "../../src/features/import/fdx";
import { readFountain } from "../../src/features/import/fountain";

// Export reliability: a script written out as Final Draft or Fountain and
// read back must come back as the same script. Checked on the whole
// feature-length filler script (with Malayalam, Tamil and Hindi lines) and
// on lines chosen because they are easy to get wrong.

const shape = (elements: readonly ScreenplayElement[]) =>
  elements.map(({ type, content }) => ({
    type,
    // Neighbouring runs with the same styling read back as one run. Names
    // print in capitals anyway, and Fountain needs them so.
    text: ((joined: string) => (type === "character" ? joined.toLocaleUpperCase() : joined))(content.map((r) => r.text).join("")),
    marks: content.flatMap((r) => (r.marks?.length ? [`${[...r.marks].sort().join("+")}:${r.text}`] : [])),
  }));

const long: Screenplay = { titlePage: { title: "Long Script", authors: ["A. Student"] }, elements: makeLongScript() };

let n = 0;
const el = (type: ScreenplayElement["type"], ...content: ScreenplayElement["content"]): ScreenplayElement => ({
  id: `t${++n}`,
  type,
  content,
});
const t = (text: string) => ({ text });

// Lines that look like other Fountain or XML syntax, or carry odd characters.
const tricky: Screenplay = {
  titlePage: { title: "Tricky: <one> & \"two\"", authors: ["Anu & Babu"] },
  elements: [
    el("sceneHeading", t("INT. MEERA'S HOUSE - KITCHEN - DAY")),
    el("action", t("INT. is painted on the door.")),
    el("action", t("EXT. and INT. both, in one line.")),
    el("action", t("THE END")),
    el("action", t("A line that ends in TO:")),
    el("action", t("# not a section, just a hash")),
    el("action", t("= not a synopsis")),
    el("action", t("~ not lyrics")),
    el("action", t("Not a /* comment */ either.")),
    el("action", t("Stars * and _underscores_ and \\ backslashes.")),
    el("action", t("Price: 5 * 3 = 15. Email: a_b@c.com")),
    el("action", t("<b>Not HTML</b> & ampersands & \"quotes\" 'apostrophes'")),
    el("action", t("Emoji 🙂 and dashes – — and ellipsis…")),
    el("action", { text: "Bold", marks: ["bold"] }, t(" then "), { text: "italic", marks: ["italic"] }, t(" then "), { text: "under", marks: ["underline"] }, t(".")),
    el("character", t("MEERA (V.O.)")),
    el("parenthetical", t("(in Malayalam)")),
    el("dialogue", t("ക്ഷമിക്കണം, ഞാൻ പറഞ്ഞത് നീ തെറ്റിദ്ധരിച്ചു.")),
    el("character", t("ராஜா")),
    el("dialogue", t("நேற்று நடந்ததை நீ மறந்துவிட்டாயா?")),
    el("character", t("JANKI")),
    el("dialogue", t("श्रद्धा रखो, सच एक दिन सामने आएगा।")),
    el("character", t("McCLANE")),
    el("dialogue", t("Lowercase in a name.")),
    el("transition", t("SMASH CUT TO:")),
    el("sceneHeading", t("EXT. ROOFTOP - NIGHT")),
    el("action", t("Last line.")),
  ],
};

describe.each([
  ["Final Draft", (s: Screenplay) => readFdx(writeFdx(s, { pageSpec: "us-letter", sceneNumbers: "off" }))],
  ["Fountain", (s: Screenplay) => readFountain(writeFountain(s, "off"))],
] as const)("%s export", (_name, roundTrip) => {
  it("brings back the whole feature-length script, element for element", () => {
    const back = roundTrip(long);
    if (!back.ok) throw new Error(back.error.message);
    expect(shape(back.value.screenplay.elements)).toEqual(shape(long.elements));
    expect(back.value.screenplay.titlePage.title).toBe("Long Script");
  });

  it("brings back lines that look like syntax, odd characters and Indian scripts", () => {
    const back = roundTrip(tricky);
    if (!back.ok) throw new Error(back.error.message);
    expect(shape(back.value.screenplay.elements)).toEqual(shape(tricky.elements));
    expect(back.value.screenplay.titlePage.title).toBe(tricky.titlePage.title);
    expect(back.value.screenplay.titlePage.authors).toEqual(tricky.titlePage.authors);
  });

  it("writes an empty script without failing, and says plainly that it has no script in it", () => {
    const back = roundTrip({ titlePage: { authors: [] }, elements: [] });
    expect(back.ok ? "opened" : back.error.message).toMatch(/no script|not a/i);
  });
});

describe("Final Draft export of this app's own file", () => {
  it("keeps two speech lines in a row apart, and a cue ending in a colon as typed", () => {
    const script: Screenplay = {
      titlePage: { authors: [] },
      elements: [el("character", t("ARJUN:")), el("dialogue", t("First line.")), el("dialogue", t("Second line."))],
    };
    const back = readFdx(writeFdx(script, { pageSpec: "us-letter", sceneNumbers: "off" }));
    if (!back.ok) throw new Error(back.error.message);
    expect(shape(back.value.screenplay.elements)).toEqual(shape(script.elements));
  });

  it("still tidies up a file from another app", () => {
    const other = writeFdx(tricky, { pageSpec: "us-letter", sceneNumbers: "off" }).replace(/<!--.*?-->\n/, "");
    const back = readFdx(other);
    expect(back.ok && back.value.report.headingsFromAction).toBe(2);
  });
});
