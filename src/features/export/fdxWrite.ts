import { numberScenes } from "../../core/layout/paginate";
import type { PageSpecId, SceneNumberMode } from "../../core/model/project";
import type { ElementType, Screenplay, TextRun, TitlePage } from "../../core/model/screenplay";

// Writes a Final Draft (.fdx) file, which Final Draft, WriterSolo, WriterDuet,
// Fade In and Highland all open. Our element types map one to one.

const TYPE_NAMES: Record<ElementType, string> = {
  sceneHeading: "Scene Heading",
  action: "Action",
  character: "Character",
  parenthetical: "Parenthetical",
  dialogue: "Dialogue",
  transition: "Transition",
  shot: "Shot",
};

export type FdxOptions = {
  pageSpec: PageSpecId;
  sceneNumbers: SceneNumberMode;
};

// XML 1.0 does not allow most control characters, even escaped.
// eslint-disable-next-line no-control-regex
const INVALID_XML = /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g;

export function escapeXml(text: string): string {
  return text
    .replace(INVALID_XML, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function styleOf(run: TextRun): string {
  const marks = run.marks ?? [];
  return [
    marks.includes("bold") ? "Bold" : null,
    marks.includes("italic") ? "Italic" : null,
    marks.includes("underline") ? "Underline" : null,
  ]
    .filter(Boolean)
    .join("+");
}

function texts(runs: readonly TextRun[]): string {
  if (runs.length === 0) return "<Text></Text>";
  return runs.map((r) => `<Text Style="${styleOf(r)}">${escapeXml(r.text)}</Text>`).join("");
}

function plain(text: string): TextRun[] {
  return [{ text }];
}

function titlePageXml(page: TitlePage): string {
  const paragraphs: { align: string; runs: TextRun[] }[] = [];
  const add = (align: string, text = "") => paragraphs.push({ align, runs: text ? plain(text) : [] });
  if (page.title) add("Center", page.title);
  add("Center");
  if (page.credit) add("Center", page.credit);
  for (const author of page.authors) add("Center", author);
  if (page.source) {
    add("Center");
    add("Center", page.source);
  }
  for (let i = 0; i < 16; i++) add("Left");
  for (const line of (page.contact ?? "").split("\n").filter(Boolean)) add("Left", line);
  if (page.draftLabel) add("Right", page.draftLabel);
  if (page.draftDate) add("Right", page.draftDate);
  return paragraphs.map((p) => `      <Paragraph Alignment="${p.align}" Type="Action">${texts(p.runs)}</Paragraph>`).join("\n");
}

/**
 * Marks a file this app wrote. On import, its element types are then trusted
 * as they are, instead of being guessed again as for files from other apps.
 * A fixed word, not the product name, so a rename keeps old exports working.
 */
export const FDX_MARK = "Written by spiral-bound";

export function writeFdx(screenplay: Screenplay, options: FdxOptions): string {
  const numbers = options.sceneNumbers === "off" ? new Map<string, string>() : numberScenes(screenplay.elements);
  const paragraphs = screenplay.elements.map((element) => {
    const number = element.type === "sceneHeading" ? (element.sceneNumber ?? numbers.get(element.id)) : undefined;
    const numberAttr = number ? ` Number="${escapeXml(number)}"` : "";
    return `    <Paragraph Type="${TYPE_NAMES[element.type]}"${numberAttr}>${texts(element.content)}</Paragraph>`;
  });
  const [width, height] = options.pageSpec === "a4" ? ["8.27", "11.69"] : ["8.50", "11.00"];
  const hasTitlePage = Boolean(screenplay.titlePage.title || screenplay.titlePage.authors.length);
  return [
    '<?xml version="1.0" encoding="UTF-8" standalone="no" ?>',
    `<!-- ${FDX_MARK} -->`,
    '<FinalDraft DocumentType="Script" Template="No" Version="4">',
    "  <Content>",
    ...paragraphs,
    "  </Content>",
    "  <PageLayout>",
    `    <PageSize Height="${height}" Width="${width}"/>`,
    "  </PageLayout>",
    ...(hasTitlePage ? ["  <TitlePage>", "    <Content>", titlePageXml(screenplay.titlePage), "    </Content>", "  </TitlePage>"] : []),
    `  <SceneNumberOptions ShowNumbersOnLeft="${options.sceneNumbers === "off" ? "No" : "Yes"}" ShowNumbersOnRight="${options.sceneNumbers === "both" ? "Yes" : "No"}"/>`,
    "</FinalDraft>",
    "",
  ].join("\n");
}
