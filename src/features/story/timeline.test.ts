import { describe, expect, it } from "vitest";
import type { SceneCard } from "../../editor/scenes/sceneList";
import { DAY_KEY, FLASHBACK_KEY, TIME_KEY, dayLabel, dayOf, previousDay, storyOrder, timelineRows } from "./timeline";

const card = (id: string): SceneCard => ({ id, index: 0, number: "", heading: id, summary: "", place: "int" });
const CARDS = ["s1", "s2", "s3", "s4", "s5"].map(card);

describe("story days", () => {
  it("reads whole numbers only, including day 0 and earlier", () => {
    expect(dayOf({ [DAY_KEY]: "3" })).toBe(3);
    expect(dayOf({ [DAY_KEY]: "-2" })).toBe(-2);
    expect(dayOf({ [DAY_KEY]: "two" })).toBeNull();
    expect(dayOf(undefined)).toBeNull();
  });

  const answers: Record<string, Record<string, string>> = {
    s1: { [DAY_KEY]: "1", [TIME_KEY]: "night" },
    s2: { [FLASHBACK_KEY]: "yes" },
    s3: { [DAY_KEY]: "2", [TIME_KEY]: "dawn" },
    s4: { [DAY_KEY]: "1", [TIME_KEY]: "morning" },
  };
  const rows = timelineRows(CARDS, (id) => answers[id]);

  it("notes, as a plain fact, when the story goes back, but not for a flashback", () => {
    expect(rows.map((r) => r.note)).toEqual([null, null, null, "Story goes back 1 day", null]);
    expect(rows[1]).toMatchObject({ day: null, flashback: true });
  });

  it("orders scenes as they happen: the past, then by day and time, then scenes with no day", () => {
    expect(storyOrder(rows).map((r) => r.card.id)).toEqual(["s2", "s4", "s1", "s3", "s5"]);
  });

  it("labels a scene's day plainly", () => {
    expect(dayLabel(rows[0]!)).toBe("Day 1 · Night");
    expect(dayLabel(rows[1]!)).toBe("Flashback");
    expect(dayLabel(rows[4]!)).toBeNull();
  });

  it("offers the nearest earlier day, leaving out flashbacks", () => {
    const withFlashback: Record<string, Record<string, string>> = { ...answers, s4: { [DAY_KEY]: "9", [FLASHBACK_KEY]: "yes" } };
    expect(previousDay(CARDS, "s5", (id) => withFlashback[id])).toBe(2);
    expect(previousDay(CARDS, "s1", (id) => answers[id])).toBeNull();
  });
});
