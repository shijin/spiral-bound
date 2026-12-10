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

  it("also knows names typed on action lines", () => {
    const typed: Line[] = [
      { type: "action", text: "Kavya" },
      { type: "dialogue", text: "Who is there?" },
      { type: "action", text: "RAVI (O.S.)" },
      { type: "action", text: "It's me." },
      { type: "action", text: "Rain falls on the roof." },
      { type: "action", text: "CUT TO:" },
      { type: "action", text: "കാവ്യ" },
      { type: "parenthetical", text: "(quietly)" },
    ];
    const found = collectNames(typed).characters;
    expect(found).toEqual(expect.arrayContaining(["KAVYA", "RAVI", "കാവ്യ"]));
    expect(found).not.toContain("IT'S ME.");
    expect(found).not.toContain("RAIN FALLS ON THE ROOF.");
    expect(found).not.toContain("CUT TO:");
    expect(suggestionsFor({ type: "action", text: "ka" }, collectNames(typed))?.items).toEqual(["KAVYA"]);
  });

  it("leaves out the line being typed", () => {
    const typed: Line[] = [{ type: "character", text: "MEERA" }, { type: "action", text: "ME" }];
    expect(collectNames(typed, 1).characters).toEqual(["MEERA"]);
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
  it("offers NAME (CONT'D) first when the same character spoke last", () => {
    expect(suggestionsFor({ type: "character", text: "me" }, names, "MEERA")?.items).toEqual(["MEERA (CONT'D)", "MEENAKSHI"]);
    expect(suggestionsFor({ type: "action", text: "Meera" }, names, "MEERA")?.items).toEqual(["MEERA (CONT'D)"]);
    expect(suggestionsFor({ type: "character", text: "me" }, names, "ARJUN")?.items).toEqual(["MEERA", "MEENAKSHI"]);
  });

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

  it("offers nothing in dialogue, or for one letter of action", () => {
    expect(suggestionsFor({ type: "action", text: "M" }, names)).toBeNull();
    expect(suggestionsFor({ type: "dialogue", text: "ME" }, names)).toBeNull();
  });
});

describe("names typed on an action line", () => {
  it("are offered after two letters, in capitals or not", () => {
    expect(suggestionsFor({ type: "action", text: "ME" }, names)?.items).toEqual(["MEERA", "MEENAKSHI"]);
    expect(suggestionsFor({ type: "action", text: "me" }, names)?.items).toEqual(["MEERA", "MEENAKSHI"]);
    // Once the line is clearly action, the list goes.
    expect(suggestionsFor({ type: "action", text: "Meera walks" }, names)).toBeNull();
    expect(suggestionsFor({ type: "action", text: "Rain" }, names)).toBeNull();
  });

  it("work for names in Indian scripts", () => {
    expect(mayBeCue("മീ")).toBe(true);
    expect(suggestionsFor({ type: "action", text: "മീ" }, names)?.items).toEqual(["മീര"]);
  });
});

describe("cue extensions", () => {
  it('are offered after "(", in the usual order, with (CONT\'D) last for a new speaker', () => {
    const s = suggestionsFor({ type: "character", text: "ARJUN (" }, names, "MEERA");
    expect(s?.items).toEqual(["(O.S.)", "(V.O.)", "(O.C.)", "(SUBTITLE)", "(PHONE)", "(CONT'D)"]);
    expect([s?.replaceFrom, s?.replaceTo]).toEqual([6, 7]);
  });

  it("put (CONT'D) first when the same character speaks again", () => {
    expect(suggestionsFor({ type: "character", text: "ARJUN (" }, names, "ARJUN")?.items[0]).toBe("(CONT'D)");
  });

  it("narrow as letters are typed, and stop once the bracket closes", () => {
    expect(suggestionsFor({ type: "character", text: "ARJUN (v" }, names)?.items).toEqual(["(V.O.)"]);
    expect(suggestionsFor({ type: "character", text: "ARJUN (V.O.)" }, names)).toBeNull();
  });

  it("are offered after a known name and a space", () => {
    const s = suggestionsFor({ type: "character", text: "ARJUN " }, names, "ARJUN");
    expect(s?.items[0]).toBe("(CONT'D)");
    expect([s?.replaceFrom, s?.replaceTo]).toEqual([6, 6]);
  });
});
