import { describe, expect, it } from "vitest";
import { collectNames, cueName, mayBeCue, parseHeading, suggestionsFor, type Line } from "./suggest";

const script: Line[] = [
  { type: "sceneHeading", text: "EXT. FORT KOCHI JETTY - NIGHT" },
  { type: "character", text: "MEERA" },
  { type: "character", text: "Meera (V.O.)" },
  { type: "character", text: "MEENAKSHI" },
  { type: "character", text: "ARJUN (CONT'D)" },
  { type: "character", text: "മീര" },
  { type: "sceneHeading", text: "INT. FERRY - CONTINUOUS" },
  { type: "sceneHeading", text: "int. ferry deck - day" },
];
const names = collectNames(script);

describe("collecting names", () => {
  it("strips extensions and merges spellings", () => {
    expect(cueName("Meera (V.O.)")).toBe("MEERA");
    expect(names.characters[0]).toBe("MEERA"); // used twice, so first
    expect(names.characters).toContain("ARJUN");
    expect(names.characters).toContain("മീര");
  });

  it("reads locations and times from scene headings", () => {
    expect(names.locations).toEqual(expect.arrayContaining(["FORT KOCHI JETTY", "FERRY", "FERRY DECK"]));
    expect(names.times).toEqual(expect.arrayContaining(["NIGHT", "CONTINUOUS", "DAY", "LATER"]));
  });

  it("splits a heading into location and time", () => {
    expect(parseHeading("INT. OLD HOUSE - NIGHT")).toEqual({ locationStart: 5, location: "OLD HOUSE", timeStart: 17, time: "NIGHT" });
    expect(parseHeading("Rain falls.")).toBeNull();
  });
});

describe("suggestions", () => {
  it('typing "ME" in a cue offers MEERA first', () => {
    const s = suggestionsFor({ type: "character", text: "ME" }, names);
    expect(s?.items).toEqual(["MEERA", "MEENAKSHI"]);
    expect([s?.replaceFrom, s?.replaceTo]).toEqual([0, 2]);
  });

  it("is not fussy about capitals", () => {
    expect(suggestionsFor({ type: "character", text: "ar" }, names)?.items).toEqual(["ARJUN"]);
  });

  it("works with Malayalam names", () => {
    expect(suggestionsFor({ type: "character", text: "മീ" }, names)?.items).toEqual(["മീര"]);
  });

  it("offers nothing once the name is complete", () => {
    expect(suggestionsFor({ type: "character", text: "ARJUN" }, names)).toBeNull();
  });

  it("offers locations after INT. or EXT.", () => {
    const s = suggestionsFor({ type: "sceneHeading", text: "INT. FE" }, names);
    expect(s?.items).toEqual(["FERRY", "FERRY DECK"]);
    expect(s?.replaceFrom).toBe(5);
  });

  it("offers times after the dash", () => {
    const s = suggestionsFor({ type: "sceneHeading", text: "INT. FERRY - N" }, names);
    expect(s?.items).toEqual(["NIGHT"]);
    expect(s?.replaceFrom).toBe(13);
  });

  it("offers nothing in dialogue, or in action written in ordinary case", () => {
    expect(suggestionsFor({ type: "action", text: "Me" }, names)).toBeNull();
    expect(suggestionsFor({ type: "dialogue", text: "ME" }, names)).toBeNull();
  });
});

describe("names typed on an action line", () => {
  it("are offered while the line is all capitals", () => {
    expect(suggestionsFor({ type: "action", text: "ME" }, names)?.items).toEqual(["MEERA", "MEENAKSHI"]);
    expect(suggestionsFor({ type: "action", text: "Me" }, names)).toBeNull();
    expect(suggestionsFor({ type: "action", text: "MEERA WALKS" }, names)).toBeNull();
  });

  it("work for names in Indian scripts, which have no capitals", () => {
    expect(mayBeCue("മീ")).toBe(true);
    expect(suggestionsFor({ type: "action", text: "മീ" }, names)?.items).toEqual(["മീര"]);
  });
});
