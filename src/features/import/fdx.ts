import { FDX_MARK } from "../export/fdxWrite";
import { newId } from "../../core/model/ids";
import type { PageSpecId, SceneNumberMode } from "../../core/model/project";
import type { ElementType, Mark, Screenplay, TextRun, TitlePage } from "../../core/model/screenplay";
import { err, ok, type Result } from "../../core/result";
import { cleanUpImport, lineText, tidyRuns, type CleanupReport, type ImportedLine, type NumberMode } from "./cleanup";

// Reads a Final Draft (.fdx) file, which WriterSolo, WriterDuet, Fade In,
// Highland and Final Draft itself can all save. Only the script and its title
// page come across; notes, revision colours and page settings stay behind.

export type ImportReport = CleanupReport & {
  scenes: number;
  elements: number;
  /** Paragraph types this app has no element for, read as action. */
  unknownTypes: string[];
  /** Dual dialogue is not built yet, so both speeches come in one after the other. */
  dualDialogue: number;
};

export type ImportedScript = {
  screenplay: Screenplay;
  pageSpec: PageSpecId;
  sceneNumbers: SceneNumberMode;
  report: ImportReport;
};

export type ImportError = { kind: "not-a-script"; message: string };

const TYPES: Record<string, ElementType> = {
  "Scene Heading": "sceneHeading",
  Action: "action",
  General: "action",
  Character: "character",
  Parenthetical: "parenthetical",
  Dialogue: "dialogue",
  Transition: "transition",
  Shot: "shot",
};

function children(parent: Element | null | undefined, name: string): Element[] {
  if (!parent) return [];
  return Array.from(parent.children).filter((c) => c.localName === name);
}

function child(parent: Element | null | undefined, name: string): Element | undefined {
  return children(parent, name)[0];
}

function runsOf(paragraph: Element): TextRun[] {
  return children(paragraph, "Text").map((t) => {
    const styles = (t.getAttribute("Style") ?? "").split("+");
    const marks: Mark[] = [];
    if (styles.includes("Bold")) marks.push("bold");
    if (styles.includes("Italic")) marks.push("italic");
    if (styles.includes("Underline")) marks.push("underline");
    const raw = t.textContent ?? "";
    const text = styles.includes("AllCaps") ? raw.toUpperCase() : raw;
    return marks.length ? { text, marks } : { text };
  });
}

export function readFdx(xml: string, mode: NumberMode = "lock"): Result<ImportedScript, ImportError> {
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  const root = doc.documentElement;
  if (doc.getElementsByTagName("parsererror").length > 0 || root.localName !== "FinalDraft") {
    return err({ kind: "not-a-script", message: "This is not a Final Draft (.fdx) script, or the file is damaged." });
  }

  // Our own export: the writer chose every type, so none is guessed again.
  const ours = [...doc.childNodes].some((n) => n.nodeType === n.COMMENT_NODE && n.textContent?.trim() === FDX_MARK);
  const unknown = new Set<string>();
  let dualDialogue = 0;
  const lines: ImportedLine[] = [];
  const readParagraph = (p: Element) => {
    const dual = child(p, "DualDialogue");
    if (dual) {
      const inner = children(dual, "Paragraph");
      if (inner.some((q) => q.textContent?.trim())) dualDialogue++;
      inner.forEach(readParagraph);
      return;
    }
    const typeName = p.getAttribute("Type") ?? "Action";
    const type = TYPES[typeName];
    if (!type) unknown.add(typeName);
    const number = typeName === "Scene Heading" ? p.getAttribute("Number") : null;
    lines.push({ type: type ?? "action", content: runsOf(p), ...(number ? { number } : {}), ...(ours ? { forced: true } : {}) });
  };
  children(child(root, "Content"), "Paragraph").forEach(readParagraph);

  const { lines: cleaned, report } = cleanUpImport(lines, mode);
  const elements = cleaned.map((l) => ({ id: newId(), ...l }));
  if (elements.length === 0) {
    return err({ kind: "not-a-script", message: "This Final Draft file has no script in it." });
  }

  const width = Number(child(child(root, "PageLayout"), "PageSize")?.getAttribute("Width"));
  const numbered = mode === "renumber" || elements.some((e) => e.sceneNumber);

  return ok({
    screenplay: { titlePage: readTitlePage(child(child(root, "TitlePage"), "Content")), elements },
    pageSpec: width > 0 && width < 8.4 ? "a4" : "us-letter",
    sceneNumbers: numbered ? sceneNumberSide(child(root, "SceneNumberOptions")) : "off",
    report: {
      ...report,
      scenes: elements.filter((e) => e.type === "sceneHeading").length,
      elements: elements.length,
      unknownTypes: [...unknown],
      dualDialogue,
    },
  });
}

function sceneNumberSide(options: Element | undefined): SceneNumberMode {
  return options?.getAttribute("ShowNumbersOnRight") === "No" ? "left" : "both";
}

const CREDIT = /^((written|screenplay|story|teleplay)\s+)?by$/i;
const DRAFT = /draft|revision|version/i;
const DATE = /\d{1,4}[/.-]\d{1,2}[/.-]\d{1,4}|\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b.*\d{4}/i;

/**
 * Final Draft keeps the title page as free paragraphs. Centred lines give the
 * title, the credit ("Written by") and the authors; the other lines give the
 * draft, date and contact details.
 */
export function readTitlePage(content: Element | undefined): TitlePage {
  const paragraphs = children(content, "Paragraph").map((p) => ({
    centred: p.getAttribute("Alignment") === "Center",
    text: lineText(tidyRuns(runsOf(p))),
  }));
  const centred = paragraphs.filter((p) => p.centred && p.text).map((p) => p.text);
  const others = paragraphs.filter((p) => !p.centred && p.text).map((p) => p.text);

  const creditAt = centred.findIndex((t) => CREDIT.test(t));
  const title = creditAt > 0 ? centred.slice(0, creditAt).join(" ") : centred[0];
  const authors = creditAt >= 0 ? centred.slice(creditAt + 1) : centred.slice(1);
  const source = authors.findIndex((t) => /^based on/i.test(t));

  const draftLabel = others.find((t) => DRAFT.test(t));
  const draftDate = others.find((t) => t !== draftLabel && DATE.test(t));
  const contact = others.filter((t) => t !== draftLabel && t !== draftDate).join("\n");

  return {
    ...(title ? { title } : {}),
    ...(creditAt >= 0 ? { credit: centred[creditAt] } : {}),
    authors: source >= 0 ? authors.slice(0, source) : authors,
    ...(source >= 0 ? { source: authors.slice(source).join(" ") } : {}),
    ...(draftLabel ? { draftLabel } : {}),
    ...(draftDate ? { draftDate } : {}),
    ...(contact ? { contact } : {}),
  };
}

/** One plain message for the writer about what the import changed. */
export function describeImport(title: string, report: ImportReport): string {
  const parts = [`Imported "${title}": ${report.scenes} ${report.scenes === 1 ? "scene" : "scenes"}.`];
  if (report.headingsFromAction > 0) {
    parts.push(`${report.headingsFromAction} scene headings typed as action are now scene headings.`);
  }
  if (report.numbersAdded.length > 0) {
    const example = report.numbersAdded[0]?.number ?? "";
    parts.push(`${report.numbersAdded.length} scenes had no number of their own and got a lettered one, like ${example}.`);
  }
  if (report.cuesFixed > 0) parts.push(`${report.cuesFixed} character names lost a colon at the end.`);
  if (report.dialogueJoined > 0) {
    parts.push(`${report.dialogueJoined} speeches broken over two lines were joined, so they wrap properly.`);
  }
  if (report.dualDialogue > 0) {
    parts.push(`Dual dialogue is not supported yet, so ${report.dualDialogue} side-by-side speeches now come one after the other.`);
  }
  if (report.unknownTypes.length > 0) parts.push(`Lines of type ${report.unknownTypes.join(", ")} came in as action.`);
  return parts.join(" ");
}
