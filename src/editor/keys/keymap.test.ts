import { describe, expect, it } from "vitest";
import { ELEMENT_TYPES } from "../../core/model/screenplay";
import { ELEMENT_SHORTCUTS, KEY_HELP, showKeys } from "./keymap";

describe("keymap", () => {
  it("gives every element its own shortcut", () => {
    const keys = ELEMENT_TYPES.map((t) => ELEMENT_SHORTCUTS[t]);
    expect(new Set(keys).size).toBe(ELEMENT_TYPES.length);
  });

  it("lists every element shortcut on the help sheet", () => {
    const listed = KEY_HELP.map((k) => k.keys);
    for (const type of ELEMENT_TYPES) {
      expect(listed).toContain(showKeys(ELEMENT_SHORTCUTS[type]));
    }
  });
});
