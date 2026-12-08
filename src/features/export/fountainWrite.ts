import { numberScenes } from "../../core/layout/paginate";
import type { SceneNumberMode } from "../../core/model/project";
import type { ScreenplayElement, TextRun, TitlePage } from "../../core/model/screenplay";

// Writes Fountain, the plain-text screenplay format (fountain.io). Any text
// editor can open it, and most screenwriting apps import it. Where a line
// could be mistaken for another element, it is "forced" with the marker
// Fountain defines for that (. ! @ >).

const HEADING_START = /^(INT|EXT|EST|INT\.?\/EXT|EXT\.?\/INT|I\/E)[.\s]/i;
const SPECIAL_START = /^[!@~>.#=]|^\[\[|^\/\*/;

/** Fountain's emphasis, with literal * and _ escaped so they stay as typed. */
export function emphasis(runs: readonly TextRun[]): string {
  return runs
    .map((run) => {
      const marks = run.marks ?? [];
      const text = run.text.replace(/([\\*_])/g, "\\$1");
      if (!text.trim()) return text;
      // Spaces stay outside the markers, or Fountain would not see them as emphasis.
      const [, lead = "", core = "", trail = ""] = /^(\s*)(.*?)(\s*)$/s.exec(text) ?? [];
      let out = core;
      if (marks.includes("underline")) out = `_${out}_`;
      if (marks.includes("italic")) out = `*${out}*`;
      if (marks.includes("bold")) out = `**${out}**`;
      return lead + out + trail;
    })
    .join("");
}

function plainText(element: ScreenplayElement): string {
  return element.content.map((r) => r.text).join("");
}

function hasLetters(text: string): boolean {
  return /[A-Za-z]/.test(text);
}

function isAllCaps(text: string): boolean {
  return hasLetters(text) && text === text.toUpperCase();
}

function lineFor(element: ScreenplayElement, number: string | undefined): string {
  const text = plainText(element);
  const marked = emphasis(element.content);
  switch (element.type) {
    case "sceneHeading": {
      const forced = HEADING_START.test(text) ? "" : ".";
      return `${forced}${marked.toUpperCase()}${number ? ` #${number}#` : ""}`;
    }
    case "character":
      // A cue needs capital Latin letters; a name in another script is forced with @.
      return hasLetters(text) ? marked.toUpperCase() : `@${marked}`;
    case "parenthetical":
      return text.startsWith("(") ? marked : `(${marked})`;
    case "dialogue":
      return marked;
    case "transition":
      return isAllCaps(text) && text.trimEnd().endsWith("TO:") ? marked : `>${marked}`;
    case "shot":
    case "action": {
      // Lines that Fountain would read as a heading, cue or transition are forced to action.
      const looksSpecial =
        HEADING_START.test(text) || SPECIAL_START.test(text) || (isAllCaps(text) && text.trimEnd().endsWith("TO:"));
      return looksSpecial ? `!${marked}` : marked;
    }
  }
}

function titlePageLines(page: TitlePage): string[] {
  const lines: string[] = [];
  const add = (key: string, values: readonly string[]) => {
    const kept = values.map((v) => v.trim()).filter(Boolean);
    if (kept.length === 0) return;
    if (kept.length === 1) lines.push(`${key}: ${kept[0]}`);
    else lines.push(`${key}:`, ...kept.map((v) => `   ${v}`));
  };
  add("Title", [page.title ?? ""]);
  add("Credit", [page.credit ?? ""]);
  add(page.authors.length > 1 ? "Authors" : "Author", page.authors);
  add("Source", [page.source ?? ""]);
  add("Draft", [page.draftLabel ?? ""]);
  add("Draft date", [page.draftDate ?? ""]);
  add("Contact", (page.contact ?? "").split("\n"));
  add("Notes", (page.notes ?? "").split("\n"));
  return lines;
}

const SPEECH = new Set(["parenthetical", "dialogue"]);

export function writeFountain(
  screenplay: { titlePage: TitlePage; elements: readonly ScreenplayElement[] },
  sceneNumbers: SceneNumberMode,
): string {
  const numbers = sceneNumbers === "off" ? new Map<string, string>() : numberScenes(screenplay.elements);
  const out: string[] = [];
  const title = titlePageLines(screenplay.titlePage);
  if (title.length > 0) out.push(...title, "");

  screenplay.elements.forEach((element, i) => {
    if (!plainText(element).trim()) return;
    const previous = screenplay.elements[i - 1];
    // A speech stays together: no blank line between a cue, its parentheticals and its dialogue.
    const joinsSpeech = SPEECH.has(element.type) && previous && (previous.type === "character" || SPEECH.has(previous.type));
    if (out.length > 0 && !joinsSpeech) out.push("");
    const number = element.type === "sceneHeading" ? (element.sceneNumber ?? numbers.get(element.id)) : undefined;
    out.push(lineFor(element, number ?? undefined));
  });
  return `${out.join("\n")}\n`;
}
