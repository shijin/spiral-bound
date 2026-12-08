import { newId } from "../../core/model/ids";
import type { Mark, TextRun, TitlePage } from "../../core/model/screenplay";
import { err, ok, type Result } from "../../core/result";
import { cleanUpImport, lineText, tidyRuns, type ImportedLine, type NumberMode } from "./cleanup";
import type { ImportError, ImportedScript } from "./fdx";

// Reads Fountain, the plain-text screenplay format (fountain.io), as written by
// Highland, Slugline, WriterSolo, Fade In, Beat and many others. Notes,
// sections, synopses and page breaks are left out; the script itself comes in.

const HEADING = /^(INT|EXT|EST|INT\.?\/EXT|EXT\.?\/INT|I\/E)[.\s]/i;
const SCENE_NUMBER = /\s*#([\w.-]+)#\s*$/;
const TRANSITION_END = /TO:$/;
const TRANSITION_WORDS = /^(FADE OUT\.?|FADE TO BLACK\.?|CUT TO BLACK\.?|FADE IN:)$/;

/** Turns Fountain emphasis (*italic*, **bold**, _underline_) into marked runs. */
export function parseEmphasis(line: string): TextRun[] {
  const runs: TextRun[] = [];
  const active = new Set<Mark>();
  let text = "";
  const flush = () => {
    if (!text) return;
    const marks = (["bold", "italic", "underline"] as const).filter((m) => active.has(m));
    runs.push(marks.length ? { text, marks } : { text });
    text = "";
  };
  const toggle = (marks: Mark[]) => {
    flush();
    for (const m of marks) {
      if (active.has(m)) active.delete(m);
      else active.add(m);
    }
  };
  let i = 0;
  while (i < line.length) {
    const ch = line[i] as string;
    if (ch === "\\" && i + 1 < line.length) {
      text += line[i + 1];
      i += 2;
      continue;
    }
    const marker = line.startsWith("***", i) ? "***" : line.startsWith("**", i) ? "**" : ch === "*" || ch === "_" ? ch : null;
    if (marker) {
      const marks: Mark[] =
        marker === "***" ? ["bold", "italic"] : marker === "**" ? ["bold"] : marker === "*" ? ["italic"] : ["underline"];
      // An opening marker counts only if it is closed later on the line; a lone * stays a star.
      const closing = marks.every((m) => active.has(m)) || line.indexOf(marker, i + marker.length) !== -1;
      if (closing) {
        toggle(marks);
        i += marker.length;
        continue;
      }
    }
    text += ch;
    i++;
  }
  flush();
  return runs;
}

/** Removes notes [[ ]] and boneyard /* *\/, which are the writer's own and never printed. */
function stripHidden(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\[\[[\s\S]*?\]\]/g, "");
}

function readTitlePage(lines: string[]): { titlePage: TitlePage; rest: string[] } {
  const firstKey = /^([A-Za-z][A-Za-z ]*):(.*)$/.exec(lines[0] ?? "");
  if (!firstKey) return { titlePage: { authors: [] }, rest: lines };
  const values = new Map<string, string[]>();
  let key = "";
  let i = 0;
  for (; i < lines.length; i++) {
    const line = lines[i] as string;
    if (!line.trim()) break;
    const match = /^([A-Za-z][A-Za-z ]*):(.*)$/.exec(line);
    if (match && !/^\s/.test(line)) {
      key = (match[1] as string).trim().toLowerCase();
      const value = (match[2] as string).trim();
      values.set(key, value ? [value] : []);
    } else if (key) {
      values.get(key)?.push(line.trim());
    }
  }
  const one = (k: string) => values.get(k)?.map((v) => lineText(tidyRuns(parseEmphasis(v)))).join(" ") || undefined;
  const many = (k: string) => (values.get(k) ?? []).map((v) => lineText(tidyRuns(parseEmphasis(v)))).filter(Boolean);
  const titlePage: TitlePage = {
    ...(one("title") ? { title: one("title") } : {}),
    ...(one("credit") ? { credit: one("credit") } : {}),
    authors: [...many("author"), ...many("authors")],
    ...(one("source") ? { source: one("source") } : {}),
    ...(one("draft") ? { draftLabel: one("draft") } : {}),
    ...(one("draft date") ? { draftDate: one("draft date") } : {}),
    ...(many("contact").length ? { contact: many("contact").join("\n") } : {}),
    ...(many("notes").length ? { notes: many("notes").join("\n") } : {}),
  };
  return { titlePage, rest: lines.slice(i) };
}

function plain(line: string): string {
  return lineText(parseEmphasis(line)).trim();
}

function isCue(line: string): boolean {
  // The part before any extension such as (V.O.) must be capitals with at least one letter.
  const name = plain(line).replace(/\s*\(.*\)\s*$/, "").replace(/\^$/, "").trim();
  return /[A-Z]/.test(name) && name === name.toUpperCase() && !HEADING.test(name);
}

export function readFountain(source: string, mode: NumberMode = "lock"): Result<ImportedScript, ImportError> {
  const all = stripHidden(source.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n")).split("\n");
  const { titlePage, rest } = readTitlePage(all);

  // Blocks are runs of lines separated by blank lines.
  const blocks: string[][] = [];
  let block: string[] = [];
  for (const raw of rest) {
    const line = raw.replace(/\t/g, "    ");
    // Sections (#), synopses (=) and page breaks (===) shape the outline, not the printed script.
    const outline = /^\s*(#|=)/.test(line);
    if (outline || (line.trim() === "" && !/^ {2}$/.test(line))) {
      if (block.length) blocks.push(block);
      block = [];
    } else block.push(line);
  }
  if (block.length) blocks.push(block);

  const lines: ImportedLine[] = [];
  let dualDialogue = 0;
  const push = (type: ImportedLine["type"], text: string, number?: string, forced = false) =>
    lines.push({ type, content: parseEmphasis(text), ...(number ? { number } : {}), ...(forced ? { forced } : {}) });

  for (const lines_ of blocks) {
    const first = (lines_[0] as string).trim();
    const headingText = first.startsWith(".") && !first.startsWith("..") ? first.slice(1) : first;
    if (lines_.length === 1 && (first !== headingText || HEADING.test(plain(first)))) {
      const number = SCENE_NUMBER.exec(headingText)?.[1];
      push("sceneHeading", headingText.replace(SCENE_NUMBER, ""), number);
      continue;
    }
    if (lines_.length === 1 && first.startsWith(">") && !first.endsWith("<")) {
      push("transition", first.slice(1).trim());
      continue;
    }
    if (lines_.length === 1 && !first.startsWith("!")) {
      const text = plain(first);
      if (text === text.toUpperCase() && (TRANSITION_END.test(text) || TRANSITION_WORDS.test(text)) && text !== "FADE IN:") {
        push("transition", first);
        continue;
      }
    }
    const forcedCue = first.startsWith("@");
    if (lines_.length > 1 && (forcedCue || (!first.startsWith("!") && isCue(first)))) {
      let cue = forcedCue ? first.slice(1) : first;
      if (cue.endsWith("^")) {
        cue = cue.slice(0, -1).trimEnd();
        dualDialogue++;
      }
      push("character", cue);
      for (const speech of lines_.slice(1)) {
        const text = speech.trim();
        if (text.startsWith("(") && text.endsWith(")")) push("parenthetical", text);
        else push("dialogue", text);
      }
      continue;
    }
    for (const line of lines_) {
      let text = line.trim();
      const forced = text.startsWith("!");
      if (forced) text = text.slice(1);
      else if (text.startsWith("~")) text = text.slice(1);
      else if (text.startsWith(">") && text.endsWith("<")) text = text.slice(1, -1).trim();
      // A lone ^ is a leftover dual dialogue marker, not part of the script.
      if (text !== "^") push("action", text, undefined, forced);
    }
  }

  const { lines: cleaned, report } = cleanUpImport(lines, mode);
  const elements = cleaned.map((l) => ({ id: newId(), ...l }));
  if (elements.length === 0) return err({ kind: "not-a-script", message: "This Fountain file has no script in it." });

  return ok({
    screenplay: { titlePage, elements },
    pageSpec: "us-letter",
    sceneNumbers: elements.some((e) => e.sceneNumber) ? "both" : "off",
    report: {
      ...report,
      scenes: elements.filter((e) => e.type === "sceneHeading").length,
      elements: elements.length,
      unknownTypes: [],
      dualDialogue,
    },
  });
}
