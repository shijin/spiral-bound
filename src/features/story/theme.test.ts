import { describe, expect, it } from "vitest";
import { changeTheme, readTheme, scenesByMark, STORY_ENTRY, THEME_MARK, writeTheme } from "./theme";

const NOW = "2026-12-09T05:00:00.000Z";

describe("the story's theme", () => {
  it("starts on the first change, and keeps each character's view by name key", () => {
    let theme = changeTheme(null, { central: "Debts" }, NOW);
    theme = changeTheme(theme, { view: { key: "MEERA", text: "Pay it back." } }, NOW);
    theme = changeTheme(theme, { question: "Can you?" }, NOW);
    expect(theme).toMatchObject({ kind: "theme", central: "Debts", question: "Can you?", views: { MEERA: "Pay it back." } });
    // An emptied view is removed.
    expect(changeTheme(theme, { view: { key: "MEERA", text: " " } }, NOW).views).toEqual({});
  });

  it("is saved beside other kinds in the story file", () => {
    const other = { id: "x", kind: "deadline", when: 3 };
    const entries = writeTheme(new Map([[STORY_ENTRY, { items: [other] }]]), changeTheme(null, { central: "Debts" }, NOW));
    expect(readTheme(entries)?.central).toBe("Debts");
    expect((entries.get(STORY_ENTRY) as { items: unknown[] }).items).toContainEqual(other);
  });

  it("gathers the scenes marked as exploring or challenging it, in script order", () => {
    const answers: Record<string, Record<string, string>> = {
      s3: { [THEME_MARK]: "explores" },
      s1: { [THEME_MARK]: "explores" },
      s2: { [THEME_MARK]: "challenges" },
      s4: { other: "x" },
    };
    expect(scenesByMark(["s1", "s2", "s3", "s4"], (id) => answers[id])).toEqual({
      explores: ["s1", "s3"],
      challenges: ["s2"],
      unmarked: 1,
    });
  });
});
