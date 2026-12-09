import { describe, expect, it } from "vitest";
import {
  addDeadline,
  changeDeadline,
  changeEscalation,
  daysLeft,
  mainDeadline,
  readClock,
  readDeadlines,
  removeDeadline,
  writeClock,
  writeDeadlines,
} from "./clock";
import { changeTheme, readTheme, writeTheme } from "./theme";

const NOW = "2026-12-09T05:30:00.000Z";

describe("the ticking clock", () => {
  it("states how a scene's day stands against a deadline, plainly", () => {
    expect(daysLeft(1, { day: 3 })).toBe("2 days left");
    expect(daysLeft(2, { day: 3 })).toBe("1 day left");
    expect(daysLeft(3, { day: 3 })).toBe("Deadline day");
    expect(daysLeft(4, { day: 3 })).toBe("After the deadline");
    expect(daysLeft(null, { day: 3 })).toBeNull();
    expect(daysLeft(1, { day: null })).toBeNull();
  });

  it("measures scenes against the first story deadline with a day, not a character's", () => {
    let list = addDeadline(addDeadline(addDeadline([], NOW), NOW), NOW);
    const [a, b, c] = list;
    list = changeDeadline(list, a!.id, { who: "ARJUN", day: 2 }, NOW);
    list = changeDeadline(list, b!.id, { what: "No day yet" }, NOW);
    list = changeDeadline(list, c!.id, { what: "Last ferry", day: 3 }, NOW);
    expect(mainDeadline(list)?.what).toBe("Last ferry");
    expect(mainDeadline(removeDeadline(list, c!.id))).toBeNull();
  });

  it("is kept beside the theme in the story file", () => {
    let entries: Map<string, unknown> = writeTheme(new Map(), changeTheme(null, { central: "Debts" }, NOW));
    const list = changeDeadline(addDeadline([], NOW), addDeadline([], NOW)[0]!.id, { day: 3 }, NOW);
    entries = writeDeadlines(entries, changeDeadline(list, list[0]!.id, { what: "Last ferry", day: 3 }, NOW));
    entries = writeClock(entries, changeEscalation(null, "Strike rumours, then police.", NOW));
    expect(readTheme(entries)?.central).toBe("Debts");
    expect(readDeadlines(entries).map((d) => [d.what, d.day])).toEqual([["Last ferry", 3]]);
    expect(readClock(entries)?.escalation).toBe("Strike rumours, then police.");
  });
});
