import { describe, expect, it } from "vitest";
import { SCENES_ENTRY, changeSceneMeta, planSceneMove, readSceneMeta, writeSceneMeta } from "./sceneMeta";

const lines = [
  { id: "t", type: "action" },
  { id: "s1", type: "sceneHeading" },
  { id: "a1", type: "action" },
  { id: "s2", type: "sceneHeading" },
  { id: "a2", type: "action" },
  { id: "d2", type: "dialogue" },
  { id: "s3", type: "sceneHeading" },
];

describe("planSceneMove", () => {
  it("moves a scene with all its lines in front of an earlier one", () => {
    expect(planSceneMove(lines, "s2", "s1")).toEqual({ from: 3, to: 6, before: 1 });
  });

  it("moves a scene to the end", () => {
    expect(planSceneMove(lines, "s1", null)).toEqual({ from: 1, to: 3, before: 7 });
  });

  it("the last scene runs to the end of the script", () => {
    expect(planSceneMove(lines, "s3", "s1")).toEqual({ from: 6, to: 7, before: 1 });
  });

  it("does nothing when the scene would land where it is", () => {
    expect(planSceneMove(lines, "s1", "s1")).toBeNull();
    expect(planSceneMove(lines, "s1", "s2")).toBeNull();
    expect(planSceneMove(lines, "s3", null)).toBeNull();
  });

  it("ignores ids that are not scene headings", () => {
    expect(planSceneMove(lines, "a1", "s1")).toBeNull();
    expect(planSceneMove(lines, "s1", "a2")).toBeNull();
  });
});

describe("scene card notes", () => {
  it("round trip, leaving out empty cards", () => {
    let meta = changeSceneMeta(new Map(), "s1", { synopsis: "They meet." });
    meta = changeSceneMeta(meta, "s1", { color: "blue" });
    meta = changeSceneMeta(meta, "s2", { synopsis: "  " });
    const entries = writeSceneMeta(new Map(), meta);
    expect(entries.get(SCENES_ENTRY)).toEqual({ items: [{ id: "s1", synopsis: "They meet.", color: "blue" }] });
    expect(readSceneMeta(entries).get("s1")).toEqual({ id: "s1", synopsis: "They meet.", color: "blue" });
  });

  it("keeps cards for scenes that were deleted", () => {
    const entries = new Map<string, unknown>([[SCENES_ENTRY, { items: [{ id: "gone", synopsis: "Old idea" }] }]]);
    const meta = changeSceneMeta(readSceneMeta(entries), "s1", { color: "red" });
    expect(readSceneMeta(writeSceneMeta(entries, meta)).get("gone")?.synopsis).toBe("Old idea");
  });

  it("keeps items it cannot read", () => {
    const odd = { id: "x", color: "chartreuse" };
    const entries = new Map<string, unknown>([[SCENES_ENTRY, { items: [odd] }]]);
    expect(writeSceneMeta(entries, new Map()).get(SCENES_ENTRY)).toEqual({ items: [odd] });
  });
});
