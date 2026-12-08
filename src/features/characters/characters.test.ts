import { describe, expect, it } from "vitest";
import type { ElementType, ScreenplayElement } from "../../core/model/screenplay";
import {
  CHARACTER_FIELD_GROUPS,
  CHARACTERS_ENTRY,
  castFromScript,
  changeCharacter,
  isBlank,
  makeCharacter,
  nameKey,
  readCharacters,
  writeCharacters,
} from "./characters";

const NOW = "2026-12-08T05:00:00.000Z";
const LATER = "2026-12-08T06:00:00.000Z";

let n = 0;
function el(type: ElementType, text: string): ScreenplayElement {
  n += 1;
  return { id: `e${n}`, type, content: [{ text }] };
}

describe("castFromScript", () => {
  it("lists each speaker once, with scenes and speeches", () => {
    const cast = castFromScript([
      el("sceneHeading", "INT. HOUSE - DAY"),
      el("character", "MEERA"),
      el("dialogue", "Hello."),
      el("character", "Arjun"),
      el("dialogue", "Hi."),
      el("character", "MEERA (CONT'D)"),
      el("dialogue", "Again."),
      el("sceneHeading", "EXT. ROAD - NIGHT"),
      el("character", "Meera (V.O.)"),
      el("dialogue", "Later."),
    ]);
    expect(cast).toEqual([
      { key: "MEERA", name: "MEERA", scenes: 2, speeches: 3, firstScene: 1 },
      { key: "ARJUN", name: "ARJUN", scenes: 1, speeches: 1, firstScene: 1 },
    ]);
  });

  it("keeps Malayalam names as written", () => {
    const cast = castFromScript([el("sceneHeading", "INT. വീട് - DAY"), el("character", "മീര"), el("dialogue", "x")]);
    expect(cast[0]?.name).toBe("മീര");
  });

  it("skips empty cues", () => {
    expect(castFromScript([el("character", "  "), el("character", "(V.O.)")])).toEqual([]);
  });
});

describe("reading and writing profiles", () => {
  it("a project without the entry has no profiles", () => {
    expect(readCharacters(new Map())).toEqual({ characters: [], unreadable: [] });
  });

  it("round trips through the entries", () => {
    const meera = makeCharacter("Meera", NOW);
    const entries = writeCharacters(new Map([["other.json", 1]]), [meera]);
    expect(entries.get("other.json")).toBe(1);
    expect(readCharacters(entries).characters).toEqual([meera]);
  });

  it("keeps items it cannot read, and fields it does not know", () => {
    const odd = { something: "from a newer app" };
    const known = { ...makeCharacter("Arjun", NOW), mood: "kept" };
    const entries = new Map<string, unknown>([[CHARACTERS_ENTRY, { items: [known, odd] }]]);
    const read = readCharacters(entries);
    expect(read.unreadable).toEqual([odd]);
    expect(read.characters[0]).toMatchObject({ name: "Arjun", mood: "kept" });
    const written = writeCharacters(entries, read.characters);
    expect(written.get(CHARACTERS_ENTRY)).toEqual({ items: [known, odd] });
  });

  it("moves a damaged entry aside instead of overwriting it", () => {
    const entries = new Map<string, unknown>([[CHARACTERS_ENTRY, "not a collection"]]);
    const written = writeCharacters(entries, [makeCharacter("Meera", NOW)]);
    expect(written.get("recovered/story-characters-json-unreadable.json")).toBe("not a collection");
    expect(readCharacters(written).characters).toHaveLength(1);
  });
});

describe("changing a profile", () => {
  it("changes one field and the time, leaving others alone", () => {
    const meera = makeCharacter("Meera", NOW);
    const arjun = makeCharacter("Arjun", NOW);
    const next = changeCharacter([meera, arjun], meera.id, { field: { key: "wound", value: "Lost her father" } }, LATER);
    expect(next[0]).toMatchObject({ fields: { wound: "Lost her father" }, updatedAt: LATER });
    expect(next[1]).toBe(arjun);
    expect(isBlank(meera)).toBe(true);
    expect(isBlank(next[0]!)).toBe(false);
  });

  it("renames and sets a role", () => {
    const meera = makeCharacter("Meera", NOW);
    const [changed] = changeCharacter([meera], meera.id, { name: "Meera Nair", role: "protagonist" }, LATER);
    expect(changed).toMatchObject({ name: "Meera Nair", role: "protagonist" });
  });

  it("matches names the way cues are matched", () => {
    expect(nameKey(" Meera (V.O.) ")).toBe("MEERA");
  });
});

describe("profile fields", () => {
  it("never repeats a key, because keys are stored in files", () => {
    const keys = CHARACTER_FIELD_GROUPS.flatMap((g) => g.fields.map((f) => f.key));
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("puts Wound, Want and Worldview first", () => {
    expect(CHARACTER_FIELD_GROUPS[0]?.fields.map((f) => f.key)).toEqual(["wound", "want", "worldview"]);
  });
});
