import { describe, expect, it } from "vitest";
import type { SceneCard } from "./sceneList";
import {
  STRUCTURE_ENTRY,
  changeSequence,
  groupScenes,
  readSequences,
  removeSequence,
  startSequence,
  writeSequences,
} from "./sequences";

const NOW = "2026-12-08T06:00:00.000Z";
const card = (id: string, index: number): SceneCard => ({ id, index, number: String(index), heading: id, summary: "", place: "int" });
const cards = [card("s1", 1), card("s2", 2), card("s3", 3), card("s4", 4)];

describe("groupScenes", () => {
  it("with no sequences, all scenes are one ungrouped run", () => {
    expect(groupScenes(cards, [])).toEqual([{ sequence: null, cards }]);
  });

  it("each sequence runs until the next one starts", () => {
    let seqs = startSequence([], "s3", "Escape", NOW);
    seqs = startSequence(seqs, "s2", "Arrival", NOW);
    const groups = groupScenes(cards, seqs);
    expect(groups.map((g) => [g.sequence?.name ?? null, g.cards.map((c) => c.id)])).toEqual([
      [null, ["s1"]],
      ["Arrival", ["s2"]],
      ["Escape", ["s3", "s4"]],
    ]);
  });

  it("follows the script when scenes move", () => {
    const seqs = startSequence([], "s3", "Escape", NOW);
    const moved = [cards[2]!, cards[0]!, cards[1]!, cards[3]!];
    expect(groupScenes(moved, seqs).map((g) => g.cards.length)).toEqual([4]);
  });

  it("hides a sequence whose first scene is gone", () => {
    const seqs = startSequence([], "deleted", "Lost", NOW);
    expect(groupScenes(cards, seqs)).toEqual([{ sequence: null, cards }]);
  });
});

describe("changing sequences", () => {
  it("a scene starts only one sequence", () => {
    const seqs = startSequence(startSequence([], "s1", "A", NOW), "s1", "B", NOW);
    expect(seqs.map((s) => s.name)).toEqual(["A"]);
  });

  it("renames, colours and removes", () => {
    const [seq] = startSequence([], "s1", "A", NOW);
    const changed = changeSequence([seq!], seq!.id, { name: "The chase", color: "red" }, "later");
    expect(changed[0]).toMatchObject({ name: "The chase", color: "red", updatedAt: "later" });
    expect(removeSequence(changed, seq!.id)).toEqual([]);
  });
});

describe("storing sequences", () => {
  it("round trips, keeping other kinds of structure for later versions", () => {
    const beat = { id: "b1", kind: "beat", name: "Midpoint" };
    const entries = new Map<string, unknown>([[STRUCTURE_ENTRY, { items: [beat] }]]);
    const seqs = startSequence(readSequences(entries), "s2", "Arrival", NOW);
    const written = writeSequences(entries, seqs);
    expect(readSequences(written)).toEqual(seqs);
    expect((written.get(STRUCTURE_ENTRY) as { items: unknown[] }).items).toContainEqual(beat);
  });
});
