import { describe, expect, it } from "vitest";
import { fileCommandFor } from "./fileShortcuts";

const key = (code: string, mods: { ctrl?: boolean; meta?: boolean; shift?: boolean; alt?: boolean } = {}) => ({
  code,
  ctrlKey: mods.ctrl ?? false,
  metaKey: mods.meta ?? false,
  shiftKey: mods.shift ?? false,
  altKey: mods.alt ?? false,
});

describe("fileCommandFor", () => {
  it("maps Ctrl+S, Ctrl+Shift+S and Ctrl+O", () => {
    expect(fileCommandFor(key("KeyS", { ctrl: true }))).toBe("save");
    expect(fileCommandFor(key("KeyS", { ctrl: true, shift: true }))).toBe("save-as");
    expect(fileCommandFor(key("KeyO", { ctrl: true }))).toBe("open");
  });

  it("accepts Cmd on a Mac", () => {
    expect(fileCommandFor(key("KeyS", { meta: true }))).toBe("save");
  });

  it("ignores plain letters and Alt shortcuts", () => {
    expect(fileCommandFor(key("KeyS"))).toBeNull();
    expect(fileCommandFor(key("KeyS", { ctrl: true, alt: true }))).toBeNull();
    expect(fileCommandFor(key("KeyB", { ctrl: true }))).toBeNull();
  });
});
