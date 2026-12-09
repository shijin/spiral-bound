// @vitest-environment jsdom
import { strToU8, unzipSync, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { findTerm, readCsv, readGlossaryFile, searchTerms } from "./glossary";

// Made-up terms only. The mentor's real glossary must never be committed.
const NOW = "2026-12-08T05:00:00.000Z";
const R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";

function xlsx(sheetXml: string, sharedStrings: string[], sheetRels = ""): Uint8Array {
  const sst = sharedStrings.map((s) => `<si><t xml:space="preserve">${s}</t></si>`).join("");
  return zipSync({
    "xl/workbook.xml": strToU8(
      `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${R}"><sheets><sheet name="Glossary" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    ),
    "xl/_rels/workbook.xml.rels": strToU8(
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="x" Target="worksheets/sheet1.xml"/></Relationships>`,
    ),
    "xl/sharedStrings.xml": strToU8(`<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${sst}</sst>`),
    "xl/worksheets/sheet1.xml": strToU8(sheetXml),
    ...(sheetRels ? { "xl/worksheets/_rels/sheet1.xml.rels": strToU8(sheetRels) } : {}),
  });
}

const SHEET = `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${R}"><sheetData>
<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c></row>
<row r="2"><c r="A2" t="s"><v>2</v></c><c r="B2" t="s"><v>3</v></c></row>
<row r="3"><c r="A3"><v>42</v></c><c r="B3" t="inlineStr"><is><t>A number used as a term.</t></is></c></row>
<row r="4"><c r="B4" t="s"><v>4</v></c></row>
<row r="5"><c r="A5" t="s"><v>5</v></c><c r="C5" t="s"><v>6</v></c></row>
</sheetData><hyperlinks><hyperlink ref="B2" r:id="rId9"/></hyperlinks></worksheet>`;
const STRINGS = ["Term ", "Meaning ", "Lantern  ", "A light carried\r\nby hand.", "A meaning with no term.", "Orphan", "Stray"];
const RELS = `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId9" Type="hyperlink" Target="https://example.com/lantern" TargetMode="External"/></Relationships>`;

describe("reading an Excel glossary", () => {
  it("reads term and meaning, tidies spaces, keeps links, sorts by term", () => {
    const read = readGlossaryFile("glossary.xlsx", xlsx(SHEET, STRINGS, RELS), NOW);
    expect(read.ok && read.value).toEqual({
      fileName: "glossary.xlsx",
      loadedAt: NOW,
      terms: [
        { term: "42", meaning: "A number used as a term." },
        { term: "Lantern", meaning: "A light carried\nby hand.", link: "https://example.com/lantern" },
      ],
    });
  });

  it("explains when the file is not a spreadsheet", () => {
    const read = readGlossaryFile("notes.xlsx", strToU8("hello"), NOW);
    expect(read.ok).toBe(false);
  });

  it("explains when no terms are found", () => {
    const empty = `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData/></worksheet>`;
    const read = readGlossaryFile("empty.xlsx", xlsx(empty, []), NOW);
    expect(!read.ok && read.error.message).toMatch(/No terms/);
  });
});

describe("reading the Tent Pegs sheet from the same file", () => {
  it("reads the terms from the glossary sheet and the pegs from the peg sheet", () => {
    const pegSheet = `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>
<row r="1"><c r="A1" t="inlineStr"><is><t>Peg</t></is></c><c r="B1" t="inlineStr"><is><t>Act</t></is></c><c r="C1" t="inlineStr"><is><t>Position</t></is></c><c r="D1" t="inlineStr"><is><t>Meaning</t></is></c></row>
<row r="2"><c r="A2" t="inlineStr"><is><t>First Lantern</t></is></c><c r="B2"><v>1</v></c><c r="C2"><v>0</v></c><c r="D2" t="inlineStr"><is><t>Where the light first shows.</t></is></c></row>
</sheetData></worksheet>`;
    const book = unzipSync(xlsx(SHEET, STRINGS, RELS));
    book["xl/workbook.xml"] = strToU8(
      `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${R}"><sheets><sheet name="Glossary" sheetId="1" r:id="rId1"/><sheet name="Tent Pegs" sheetId="2" r:id="rId2"/></sheets></workbook>`,
    );
    book["xl/_rels/workbook.xml.rels"] = strToU8(
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="x" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="x" Target="worksheets/sheet2.xml"/></Relationships>`,
    );
    book["xl/worksheets/sheet2.xml"] = strToU8(pegSheet);
    const read = readGlossaryFile("glossary.xlsx", zipSync(book), NOW);
    expect(read.ok && read.value.terms.map((t) => t.term)).toEqual(["42", "Lantern"]);
    expect(read.ok && read.value.templates).toEqual([
      {
        name: "Tent Pegs",
        source: "mentor",
        pegs: [{ name: "First Lantern", act: "1", position: 0, meaning: "Where the light first shows.", terms: [] }],
      },
    ]);
  });
});

describe("reading a CSV glossary", () => {
  it("handles quotes, commas and new lines inside cells", () => {
    expect(readCsv('a,"b, c"\r\n"say ""hi""","two\nlines"').map((r) => r.map((c) => c.text))).toEqual([
      ["a", "b, c"],
      ['say "hi"', "two\nlines"],
    ]);
  });

  it("uses the header to find the columns", () => {
    const csv = "Notes,Term,Definition\nx,Beat,The smallest unit of change.\n";
    const read = readGlossaryFile("g.csv", strToU8(csv), NOW);
    expect(read.ok && read.value.terms).toEqual([{ term: "Beat", meaning: "The smallest unit of change." }]);
  });
});

describe("finding terms", () => {
  const terms = [
    { term: "Lantern", meaning: "A light." },
    { term: "Lamp post", meaning: "Tall." },
    { term: "Torch", meaning: "Like a lantern, but brighter." },
  ];

  it("finds a term ignoring case and spaces", () => {
    expect(findTerm(terms, " lantern ")?.meaning).toBe("A light.");
    expect(findTerm(terms, "Candle")).toBeNull();
  });

  it("lists name matches before meaning matches", () => {
    expect(searchTerms(terms, "lantern").map((t) => t.term)).toEqual(["Lantern", "Torch"]);
    expect(searchTerms(terms, "")).toHaveLength(3);
  });
});
