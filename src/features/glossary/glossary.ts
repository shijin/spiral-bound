import { strFromU8, unzipSync, type Unzipped } from "fflate";
import { err, ok, type Result } from "../../core/result";
import { isPegSheet, pegsFromRows } from "../structure/tentPegs";
import type { StructureTemplate } from "../structure/templates";

// The glossary is the mentor's own material, so it never ships inside the
// app or its public code. A student loads the mentor's spreadsheet once; the
// app keeps the terms in the browser from then on.

export type GlossaryTerm = {
  readonly term: string;
  readonly meaning: string;
  /** A "read more" link from the spreadsheet cell, if it had one. */
  readonly link?: string;
};

export type Glossary = {
  readonly terms: readonly GlossaryTerm[];
  /** The file it came from, shown so the writer knows which version is loaded. */
  readonly fileName: string;
  readonly loadedAt: string;
  /**
   * The mentor's structure templates: one for each peg sheet in the same
   * file, named after its sheet, such as "12 Pegs" and "10 Pegs".
   */
  readonly templates?: readonly StructureTemplate[];
};

export type GlossaryError = { readonly message: string };

/** Reads an Excel (.xlsx) or CSV file whose first two columns are term and meaning. */
export function readGlossaryFile(fileName: string, bytes: Uint8Array, now: string): Result<Glossary, GlossaryError> {
  const sheets = /\.csv$/i.test(fileName)
    ? ok([{ name: "Glossary", rows: readCsv(new TextDecoder().decode(bytes)) }])
    : readXlsx(bytes);
  if (!sheets.ok) return sheets;
  // The terms are on the first sheet that is not a tent peg sheet.
  const pegSheets = sheets.value.filter((s) => isPegSheet(s.rows));
  const termRows = sheets.value.find((s) => !pegSheets.includes(s))?.rows ?? [];
  const terms = termsFromRows(termRows);
  if (terms.length === 0) {
    return err({ message: "No terms were found. The first column should hold the term and the second its meaning." });
  }
  const templates: StructureTemplate[] = pegSheets
    .map((s) => ({ name: s.name.trim() || "Tent Pegs", source: "mentor" as const, pegs: pegsFromRows(s.rows) }))
    .filter((t) => t.pegs.length > 0);
  return ok(templates.length > 0 ? { terms, fileName, loadedAt: now, templates } : { terms, fileName, loadedAt: now });
}

type Cell = { text: string; link?: string };
type Row = Cell[];

function tidy(text: string): string {
  return text.replace(/\r\n?/g, "\n").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
}

function termsFromRows(rows: readonly Row[]): GlossaryTerm[] {
  // A header row ("Term", "Meaning") says which columns to use; otherwise the first two.
  let termCol = 0;
  let meaningCol = 1;
  let start = 0;
  const headerAt = rows.findIndex((r) => r.some((c) => /^terms?$/i.test(c.text.trim())));
  if (headerAt !== -1 && headerAt < 5) {
    const header = rows[headerAt]!;
    termCol = header.findIndex((c) => /^terms?$/i.test(c.text.trim()));
    const m = header.findIndex((c) => /^(meaning|definition|description)s?$/i.test(c.text.trim()));
    meaningCol = m === -1 ? termCol + 1 : m;
    start = headerAt + 1;
  }
  const terms: GlossaryTerm[] = [];
  for (const row of rows.slice(start)) {
    const term = tidy(row[termCol]?.text ?? "");
    const meaningCell = row[meaningCol];
    const meaning = tidy(meaningCell?.text ?? "");
    if (!term || !meaning) continue;
    const link = meaningCell?.link ?? row[termCol]?.link;
    terms.push(link ? { term, meaning, link } : { term, meaning });
  }
  return terms.sort((a, b) => a.term.localeCompare(b.term, undefined, { numeric: true, sensitivity: "base" }));
}

/** Plain CSV as Excel and Google Sheets write it: quotes around cells with commas, quotes or new lines. */
export function readCsv(text: string): Row[] {
  const rows: Row[] = [];
  let row: Row = [];
  let cell = "";
  let quoted = false;
  const body = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (quoted) {
      if (ch === '"' && body[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push({ text: cell });
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && body[i + 1] === "\n") i++;
      row.push({ text: cell });
      rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  if (cell || row.length) {
    row.push({ text: cell });
    rows.push(row);
  }
  return rows;
}

const NOT_A_SPREADSHEET: GlossaryError = {
  message: "That file could not be read as a spreadsheet. Use the Excel (.xlsx) or CSV file of the glossary.",
};

function xml(files: Unzipped, path: string): Document | null {
  const bytes = files[path];
  if (!bytes) return null;
  const doc = new DOMParser().parseFromString(strFromU8(bytes), "application/xml");
  return doc.getElementsByTagName("parsererror").length > 0 ? null : doc;
}

// Tags are matched by local name, so any namespace prefix the writing app chose works.
function all(node: Document | Element, name: string): Element[] {
  return Array.from(node.getElementsByTagNameNS("*", name));
}

function relationshipTargets(files: Unzipped, path: string): Map<string, string> {
  const targets = new Map<string, string>();
  const doc = xml(files, path);
  if (!doc) return targets;
  for (const rel of all(doc, "Relationship")) {
    const id = rel.getAttribute("Id");
    const target = rel.getAttribute("Target");
    if (id && target) targets.set(id, target);
  }
  return targets;
}

/** "B12" to the zero-based column 1. */
function columnOf(ref: string): number {
  const letters = /^[A-Z]+/i.exec(ref)?.[0].toUpperCase() ?? "A";
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

// Only what a glossary needs from the .xlsx format: each sheet's cell text,
// in workbook order, and any web links on cells.
type Sheet = { readonly name: string; readonly rows: Row[] };

function readXlsx(bytes: Uint8Array): Result<Sheet[], GlossaryError> {
  let files: Unzipped;
  try {
    files = unzipSync(bytes);
  } catch {
    return err(NOT_A_SPREADSHEET);
  }

  const shared: string[] = [];
  const strings = xml(files, "xl/sharedStrings.xml");
  if (strings) {
    for (const si of all(strings, "si")) {
      // Phonetic guides (rPh) are not part of the visible text.
      shared.push(
        all(si, "t")
          .filter((t) => t.parentElement?.localName !== "rPh")
          .map((t) => t.textContent ?? "")
          .join(""),
      );
    }
  }

  const sheets: Sheet[] = [];
  for (const { name, path } of sheetPaths(files)) {
    const sheet = xml(files, path);
    if (sheet) sheets.push({ name, rows: sheetRows(files, path, sheet, shared) });
  }
  return sheets.length > 0 ? ok(sheets) : err(NOT_A_SPREADSHEET);
}

function sheetRows(files: Unzipped, sheetPath: string, sheet: Document, shared: readonly string[]): Row[] {
  const relsPath = sheetPath.replace(/([^/]+)$/, "_rels/$1.rels");
  const targets = relationshipTargets(files, relsPath);
  const links = new Map<string, string>();
  for (const h of all(sheet, "hyperlink")) {
    const ref = h.getAttribute("ref");
    const id = h.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id") ?? h.getAttribute("r:id");
    const target = id ? targets.get(id) : undefined;
    // Only web links: a link to another cell in the workbook means nothing here.
    if (ref && target && /^https?:\/\//i.test(target)) links.set(ref.split(":")[0]!.toUpperCase(), target);
  }

  const rows: Row[] = [];
  for (const r of all(sheet, "row")) {
    const row: Row = [];
    for (const c of all(r, "c")) {
      const ref = (c.getAttribute("r") ?? "").toUpperCase();
      const type = c.getAttribute("t");
      const value = all(c, "v")[0]?.textContent ?? "";
      let text: string;
      if (type === "s") text = shared[Number(value)] ?? "";
      else if (type === "inlineStr") text = all(c, "t").map((t) => t.textContent ?? "").join("");
      else text = value;
      const col = ref ? columnOf(ref) : row.length;
      const link = links.get(ref);
      row[col] = link ? { text, link } : { text };
    }
    rows.push(Array.from(row, (cell) => cell ?? { text: "" }));
  }
  return rows;
}

/** The workbook's sheets, with their tab names, in the order the tabs show them. */
function sheetPaths(files: Unzipped): { name: string; path: string }[] {
  const workbook = xml(files, "xl/workbook.xml");
  const targets = relationshipTargets(files, "xl/_rels/workbook.xml.rels");
  const paths: { name: string; path: string }[] = [];
  for (const sheet of workbook ? all(workbook, "sheet") : []) {
    const id =
      sheet.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id") ??
      sheet.getAttribute("r:id");
    const target = id ? targets.get(id) : undefined;
    if (!target) continue;
    const path = target.startsWith("/") ? target.slice(1) : `xl/${target}`;
    if (files[path]) paths.push({ name: sheet.getAttribute("name") ?? "", path });
  }
  if (paths.length === 0 && files["xl/worksheets/sheet1.xml"]) paths.push({ name: "", path: "xl/worksheets/sheet1.xml" });
  return paths;
}

function normal(text: string): string {
  return text.normalize("NFC").trim().toLocaleLowerCase();
}

/** The entry for a term, ignoring case and stray spaces. */
export function findTerm(terms: readonly GlossaryTerm[], term: string): GlossaryTerm | null {
  const wanted = normal(term);
  return terms.find((t) => normal(t.term) === wanted) ?? null;
}

/** Terms whose name matches come first, then terms that mention the words in their meaning. */
export function searchTerms(terms: readonly GlossaryTerm[], query: string): GlossaryTerm[] {
  const q = normal(query);
  if (!q) return [...terms];
  const inName = terms.filter((t) => normal(t.term).includes(q));
  const inMeaning = terms.filter((t) => !normal(t.term).includes(q) && normal(t.meaning).includes(q));
  return [...inName, ...inMeaning];
}
