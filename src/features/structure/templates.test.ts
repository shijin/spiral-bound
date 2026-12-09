import { describe, expect, it } from "vitest";
import { STRUCTURE_ENTRY, readSequences, writeSequences } from "../../editor/scenes/sequences";
import { readPegNotes, renamePegNote, changePegNote, writePegNotes } from "./tentPegs";
import {
  activeTemplate,
  changeOwnBeats,
  chooseTemplate,
  explanationFor,
  MY_OWN,
  ownTemplate,
  readStructureChoice,
  startOwn,
  templatesOnOffer,
  THREE_ACT,
  writeStructureChoice,
  type StructureTemplate,
} from "./templates";

// Made-up templates only. The mentor's real structure must never be committed.
const peg = (name: string, act: "1" | "2A" | "2B" | "3", meaning = "") => ({ name, act, position: 0, meaning, terms: [] });
const LONG: StructureTemplate = {
  name: "Long Pegs",
  source: "mentor",
  pegs: [peg("First Lantern", "1", "Where the light first shows."), peg("Door Shuts", "1"), peg("Low Tide", "2B")],
};
const SHORT: StructureTemplate = { name: "Short Pegs", source: "mentor", pegs: [peg("First Lantern", "1"), peg("Last", "3")] };
const NOW = "2026-12-09T04:00:00.000Z";

describe("which template a story uses", () => {
  const offered = templatesOnOffer([LONG, SHORT]);

  it("offers the mentor's templates in the file's order, then three act", () => {
    expect(offered.map((t) => t.name)).toEqual(["Long Pegs", "Short Pegs", THREE_ACT]);
    expect(templatesOnOffer([]).map((t) => t.name)).toEqual([THREE_ACT]);
  });

  it("skips a sheet that repeats a name or borrows My own", () => {
    const own = { ...SHORT, name: "my own" };
    expect(templatesOnOffer([LONG, { ...LONG }, own]).map((t) => t.name)).toEqual(["Long Pegs", THREE_ACT]);
  });

  it("uses the mentor's first by default, and three act with no mentor file", () => {
    expect(activeTemplate(offered, null).template.name).toBe("Long Pegs");
    expect(activeTemplate(templatesOnOffer([]), null).template.name).toBe(THREE_ACT);
  });

  it("uses the chosen one, and says when it is not loaded here", () => {
    expect(activeTemplate(offered, chooseTemplate(null, "short pegs", NOW)).template.name).toBe("Short Pegs");
    const gone = activeTemplate(templatesOnOffer([]), chooseTemplate(null, "Short Pegs", NOW));
    expect(gone).toMatchObject({ template: { name: THREE_ACT }, missing: "Short Pegs" });
  });
});

describe("the writer's own beats", () => {
  it("start as a copy of a template, with empty notes", () => {
    const choice = startOwn(null, LONG, NOW);
    expect(choice.template).toBe(MY_OWN);
    expect(choice.own.map((b) => [b.name, b.act, b.note])).toEqual([
      ["First Lantern", "1", ""],
      ["Door Shuts", "1", ""],
      ["Low Tide", "2B", ""],
    ]);
    expect(activeTemplate([LONG], choice).template.pegs.map((p) => p.position)).toEqual([0, 50, 100]);
  });

  it("can be added after their act, moved, renamed, re-acted and removed", () => {
    let choice = startOwn(null, LONG, NOW);
    choice = changeOwnBeats(choice, { type: "add", name: "New", act: "1" }, NOW).choice;
    expect(choice.own.map((b) => b.name)).toEqual(["First Lantern", "Door Shuts", "New", "Low Tide"]);
    const id = (name: string) => choice.own.find((b) => b.name === name)!.id;
    choice = changeOwnBeats(choice, { type: "move", id: id("New"), by: -1 }, NOW).choice;
    expect(choice.own.map((b) => b.name)).toEqual(["First Lantern", "New", "Door Shuts", "Low Tide"]);
    const renamed = changeOwnBeats(choice, { type: "rename", id: id("New"), name: "Spark" }, NOW);
    expect(renamed.renamed).toEqual({ from: "New", to: "Spark" });
    choice = changeOwnBeats(renamed.choice, { type: "act", id: id("Low Tide"), act: "3" }, NOW).choice;
    choice = changeOwnBeats(choice, { type: "remove", id: id("Door Shuts") }, NOW).choice;
    expect(choice.own.map((b) => [b.name, b.act])).toEqual([
      ["First Lantern", "1"],
      ["Spark", "1"],
      ["Low Tide", "3"],
    ]);
  });

  it("leave out blank names, and make no template when there are none", () => {
    expect(ownTemplate([])).toBeNull();
    expect(ownTemplate([{ id: "a", name: " ", act: "1", note: "" }])).toBeNull();
  });

  it("explain themselves with the writer's note, or a loaded template's beat of the same name", () => {
    expect(explanationFor(peg("First Lantern", "1"), [LONG]).meaning).toBe("Where the light first shows.");
    expect(explanationFor(peg("First Lantern", "1", "Mine."), [LONG]).meaning).toBe("Mine.");
    expect(explanationFor(peg("Unknown", "1"), [LONG]).meaning).toBe("");
  });
});

describe("saving the choice", () => {
  it("keeps sequences and peg notes in the same file", () => {
    let entries: Map<string, unknown> = writeSequences(new Map(), [
      { id: "s", kind: "sequence", name: "Escape", startSceneId: "h1", color: null, createdAt: NOW, updatedAt: NOW },
    ]);
    entries = writePegNotes(entries, changePegNote([], "Door Shuts", { outline: "x" }, NOW));
    entries = writeStructureChoice(entries, startOwn(null, SHORT, NOW));
    entries = writeStructureChoice(entries, chooseTemplate(readStructureChoice(entries), "Long Pegs", NOW));
    expect(readSequences(entries)).toHaveLength(1);
    expect(readPegNotes(entries)).toHaveLength(1);
    expect(readStructureChoice(entries)).toMatchObject({ template: "Long Pegs", own: [{ name: "First Lantern" }, { name: "Last" }] });
    expect((entries.get(STRUCTURE_ENTRY) as { items: unknown[] }).items).toHaveLength(3);
  });

  it("carries a renamed beat's outline, unless the new name already has one", () => {
    const notes = changePegNote(changePegNote([], "Old", { outline: "a" }, NOW), "Taken", { outline: "b" }, NOW);
    expect(renamePegNote(notes, "Old", "New", NOW).map((n) => n.peg)).toEqual(["New", "Taken"]);
    expect(renamePegNote(notes, "Old", "Taken", NOW).map((n) => n.peg)).toEqual(["Old", "Taken"]);
  });
});
