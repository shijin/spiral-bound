import { describe, expect, it } from "vitest";
import { LINE_FLAGS, LINE_FLAGS_ENTRY, flagTag, readLineFlags, setLineFlag, writeLineFlags } from "./lineFlags";

describe("line flags", () => {
  it("round trip, leaving out lines with no flags", () => {
    let flags = setLineFlag(new Map(), "d1", "subtext", true);
    flags = setLineFlag(flags, "d1", "character", true);
    flags = setLineFlag(flags, "d2", "repeats", true);
    flags = setLineFlag(flags, "d2", "repeats", false);
    const entries = writeLineFlags(new Map(), flags);
    expect(entries.get(LINE_FLAGS_ENTRY)).toEqual({ items: [{ id: "d1", flags: ["subtext", "character"] }] });
    expect(readLineFlags(entries).get("d1")).toEqual(["subtext", "character"]);
  });

  it("does not add the same flag twice", () => {
    let flags = setLineFlag(new Map(), "d1", "want", true);
    flags = setLineFlag(flags, "d1", "want", true);
    expect(flags.get("d1")).toEqual(["want"]);
  });

  it("keeps flags of deleted lines and items it cannot read", () => {
    const odd = { id: "x", flags: "subtext" };
    const entries = new Map<string, unknown>([[LINE_FLAGS_ENTRY, { items: [{ id: "gone", flags: ["repeats"] }, odd] }]]);
    const written = writeLineFlags(entries, setLineFlag(readLineFlags(entries), "d1", "want", true));
    expect(readLineFlags(written).get("gone")).toEqual(["repeats"]);
    expect((written.get(LINE_FLAGS_ENTRY) as { items: unknown[] }).items).toContainEqual(odd);
  });

  it("shows the tag in checklist order, unknown flags last", () => {
    expect(flagTag(["subtext", "someday", "character"])).toBe("Character · Subtext · someday");
    expect(flagTag([])).toBe("");
  });

  it("every flag has a unique key", () => {
    expect(new Set(LINE_FLAGS.map((f) => f.key)).size).toBe(LINE_FLAGS.length);
  });
});
