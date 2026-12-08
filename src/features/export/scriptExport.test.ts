// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import type { Screenplay, ScreenplayElement } from "../../core/model/screenplay";
import { readFdx } from "../import/fdx";
import { readFountain } from "../import/fountain";
import { writeFdx } from "./fdxWrite";
import { emphasis, writeFountain } from "./fountainWrite";

let n = 0;
function el(type: ScreenplayElement["type"], text: string, extra: Partial<ScreenplayElement> = {}): ScreenplayElement {
  n++;
  return { id: `e${n}`, type, content: [{ text }], ...extra };
}

const SCRIPT: Screenplay = {
  titlePage: { title: "The Last Ferry", credit: "Written by", authors: ["A. Student"], draftLabel: "Second draft", contact: "student@example.com" },
  elements: [
    el("sceneHeading", "EXT. JETTY - NIGHT", { sceneNumber: "1" }),
    { id: "styled", type: "action", content: [{ text: "Rain on the " }, { text: "old", marks: ["bold", "italic"] }, { text: " boards & <ropes>." }] },
    el("character", "MEERA"),
    el("parenthetical", "(quietly)"),
    el("dialogue", "നീ എവിടെ?"),
    el("character", "നീല"),
    el("dialogue", "Here."),
    el("action", "SILENCE."),
    el("sceneHeading", "FLASHBACK - THE BOATHOUSE"),
    el("transition", "CUT TO:"),
    el("transition", "Fade out."),
  ],
};

const shape = (s: Screenplay) => s.elements.map(({ type, content, sceneNumber }) => ({ type, content, sceneNumber: sceneNumber ?? null }));

describe("Final Draft export", () => {
  it("opens again exactly as it was", () => {
    const back = readFdx(writeFdx(SCRIPT, { pageSpec: "a4", sceneNumbers: "left" }));
    if (!back.ok) throw new Error(back.error.message);
    expect(shape(back.value.screenplay)).toEqual(shape({ ...SCRIPT, elements: SCRIPT.elements.map((e) => (e.id === "e8" ? { ...e, sceneNumber: "2" } : e)) }));
    expect(back.value.screenplay.titlePage).toEqual(SCRIPT.titlePage);
    expect(back.value.pageSpec).toBe("a4");
    expect(back.value.sceneNumbers).toBe("left");
  });

  it("escapes characters XML treats specially", () => {
    expect(writeFdx(SCRIPT, { pageSpec: "us-letter", sceneNumbers: "off" })).toContain("boards &amp; &lt;ropes&gt;.");
  });
});

describe("Fountain export", () => {
  const text = writeFountain(SCRIPT, "both");

  it("writes plain Fountain, forcing lines that could be misread", () => {
    expect(text).toContain("EXT. JETTY - NIGHT #1#");
    expect(text).toContain("MEERA\n(quietly)\nനീ എവിടെ?");
    expect(text).toContain("@നീല\nHere.");
    expect(text).toContain(".FLASHBACK - THE BOATHOUSE #2#");
    expect(text).toContain("\nCUT TO:\n");
    expect(text).toContain(">Fade out.");
    expect(text.startsWith("Title: The Last Ferry\nCredit: Written by\nAuthor: A. Student\nDraft: Second draft\nContact: student@example.com\n\n")).toBe(true);
  });

  it("opens again with the same elements", () => {
    const back = readFountain(text);
    if (!back.ok) throw new Error(back.error.message);
    expect(shape(back.value.screenplay)).toEqual(shape({ ...SCRIPT, elements: SCRIPT.elements.map((e) => (e.id === "e8" ? { ...e, sceneNumber: "2" } : e)) }));
    expect(back.value.screenplay.titlePage).toMatchObject({ title: "The Last Ferry", authors: ["A. Student"] });
  });

  it("forces an action line that would read as a heading, and reads it back as action", () => {
    const forced = writeFountain({ titlePage: { authors: [] }, elements: [el("action", "INT. is what the sign says.")] }, "off");
    expect(forced).toBe("!INT. is what the sign says.\n");
    const back = readFountain(forced);
    expect(back.ok && back.value.screenplay.elements[0]?.type).toBe("action");
  });

  it("keeps spaces outside emphasis markers and escapes stars", () => {
    expect(emphasis([{ text: "a " }, { text: "bold ", marks: ["bold"] }, { text: "5*3" }])).toBe("a **bold** 5\\*3");
  });
});
