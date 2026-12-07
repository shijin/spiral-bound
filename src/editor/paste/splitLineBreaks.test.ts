// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { getSchema } from "@tiptap/core";
import { DOMParser as PMDOMParser } from "@tiptap/pm/model";
import { screenplaySchemaExtensions } from "../schema/nodes";
import { splitLineBreaks } from "./splitLineBreaks";

const schema = getSchema(screenplaySchemaExtensions);

function pasteAsLines(html: string): string[] {
  const div = document.createElement("div");
  div.innerHTML = splitLineBreaks(html);
  const doc = PMDOMParser.fromSchema(schema).parse(div);
  const out: string[] = [];
  doc.forEach((n) => out.push(`${n.type.name}: ${n.textContent}`));
  return out;
}

describe("pasting from other apps", () => {
  it("splits a line break inside a paragraph into two lines", () => {
    expect(pasteAsLines('<p class="MsoNormal">ASHOK<br>Late again today, Arjun?</p>')).toEqual([
      "action: ASHOK",
      "action: Late again today, Arjun?",
    ]);
  });

  it("keeps bold text intact when splitting", () => {
    expect(pasteAsLines("<p><b>MEERA<br>Wait.</b></p>")).toEqual(["action: MEERA", "action: Wait."]);
  });

  it("reads ordinary paragraphs, lists and headings as action", () => {
    expect(pasteAsLines("<h2>Title</h2><p>One.</p><ul><li>Two.</li></ul>")).toEqual([
      "action: Title",
      "action: One.",
      "action: Two.",
    ]);
  });

  it("keeps element types when copying inside the app", () => {
    expect(
      pasteAsLines('<p data-type="character" class="sp-el sp-character">ASHOK</p><p data-type="dialogue" class="sp-el sp-dialogue">Late again.</p>'),
    ).toEqual(["character: ASHOK", "dialogue: Late again."]);
  });

  it("leaves html without line breaks untouched", () => {
    const html = "<p>Nothing to split.</p>";
    expect(splitLineBreaks(html)).toBe(html);
  });
});
