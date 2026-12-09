import { describe, expect, it } from "vitest";
import {
  addRelationship,
  changeRelationship,
  peopleOf,
  readRelationships,
  relationshipCounts,
  removeRelationship,
  turnsInOrder,
  writeRelationships,
} from "./relationships";

const NOW = "2026-12-09T05:00:00.000Z";

describe("relationships", () => {
  it("are one per pair, in either order, and never with oneself", () => {
    const first = addRelationship([], "MEERA", "ARJUN", NOW);
    expect(first.items).toHaveLength(1);
    const again = addRelationship(first.items, "ARJUN", "MEERA", NOW);
    expect(again.items).toHaveLength(1);
    expect(again.id).toBe(first.id);
    expect(addRelationship([], "MEERA", "MEERA", NOW).id).toBeNull();
  });

  it("toggle kinds and the writer's own words, ignoring case", () => {
    const { items, id } = addRelationship([], "A", "B", NOW);
    let next = changeRelationship(items, id!, { type: "toggleType", value: "secret" }, NOW);
    next = changeRelationship(next, id!, { type: "toggleType", value: "Debt " }, NOW);
    expect(next[0]!.types).toEqual(["secret", "Debt"]);
    next = changeRelationship(next, id!, { type: "toggleType", value: "debt" }, NOW);
    expect(next[0]!.types).toEqual(["secret"]);
  });

  it("keep turns, shown pinned ones first in script order", () => {
    const { items, id } = addRelationship([], "A", "B", NOW);
    let next = changeRelationship(items, id!, { type: "addTurn" }, NOW);
    next = changeRelationship(next, id!, { type: "addTurn" }, NOW);
    next = changeRelationship(next, id!, { type: "addTurn" }, NOW);
    const [t1, t2, t3] = next[0]!.turns;
    next = changeRelationship(next, id!, { type: "turn", turnId: t1!.id, sceneId: "s3", text: "late" }, NOW);
    next = changeRelationship(next, id!, { type: "turn", turnId: t2!.id, sceneId: "s1" }, NOW);
    expect(turnsInOrder(next[0]!.turns, ["s1", "s2", "s3"]).map((t) => t.id)).toEqual([t2!.id, t1!.id, t3!.id]);
    // A turn whose scene is gone counts as not pinned.
    expect(turnsInOrder(next[0]!.turns, ["s3"]).map((t) => t.id)).toEqual([t1!.id, t2!.id, t3!.id]);
    next = changeRelationship(next, id!, { type: "removeTurn", turnId: t3!.id }, NOW);
    expect(next[0]!.turns).toHaveLength(2);
    expect(next[0]!.turns[0]!.text).toBe("late");
  });

  it("are counted per character and saved with the project", () => {
    let items = addRelationship([], "A", "B", NOW).items;
    items = addRelationship(items, "A", "C", NOW).items;
    expect(relationshipCounts(items)).toEqual(new Map([["A", 2], ["B", 1], ["C", 1]]));
    const entries = writeRelationships(new Map(), items);
    expect(readRelationships(entries)).toEqual(items);
    expect(removeRelationship(items, items[0]!.id)).toHaveLength(1);
  });

  it("list the script's cast first, then profiles with no lines, with roles", () => {
    const cast = [{ key: "MEERA", name: "MEERA", scenes: 2, speeches: 3, firstScene: 1 }];
    const profile = (name: string, role: "protagonist" | null) => ({ id: name, name, role, fields: {}, createdAt: NOW, updatedAt: NOW });
    expect(peopleOf(cast, [profile("Ravi", null), profile("Meera", "protagonist")])).toEqual([
      { key: "MEERA", name: "Meera", role: "Protagonist" },
      { key: "RAVI", name: "Ravi", role: null },
    ]);
  });
});
