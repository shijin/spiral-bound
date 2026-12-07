import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Autosaver } from "./autosaver";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("autosaver", () => {
  it("saves once, a second after the first change, however many changes come in between", async () => {
    const save = vi.fn(() => Promise.resolve());
    const a = new Autosaver(save, 1000);
    a.changed();
    await vi.advanceTimersByTimeAsync(400);
    a.changed();
    a.changed();
    expect(save).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(600);
    expect(save).toHaveBeenCalledTimes(1);
  });

  it("keeps saving every second during continuous typing", async () => {
    const save = vi.fn(() => Promise.resolve());
    const a = new Autosaver(save, 1000);
    for (let ms = 0; ms < 5000; ms += 100) {
      a.changed();
      await vi.advanceTimersByTimeAsync(100);
    }
    expect(save.mock.calls.length).toBeGreaterThanOrEqual(4);
  });

  it("does nothing when nothing changed", async () => {
    const save = vi.fn(() => Promise.resolve());
    const a = new Autosaver(save, 1000);
    await a.flush();
    await vi.advanceTimersByTimeAsync(5000);
    expect(save).not.toHaveBeenCalled();
  });

  it("saves straight away on flush", async () => {
    const save = vi.fn(() => Promise.resolve());
    const a = new Autosaver(save, 1000);
    a.changed();
    await a.flush();
    expect(save).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(2000);
    expect(save).toHaveBeenCalledTimes(1);
  });

  it("never runs two saves at once, and catches changes made during a save", async () => {
    let running = 0;
    let most = 0;
    const save = vi.fn(async () => {
      running++;
      most = Math.max(most, running);
      await new Promise((r) => setTimeout(r, 1500));
      running--;
    });
    const a = new Autosaver(save, 1000);
    a.changed();
    await vi.advanceTimersByTimeAsync(1100); // first save starts
    a.changed(); // change during the save
    await vi.advanceTimersByTimeAsync(5000);
    expect(most).toBe(1);
    expect(save).toHaveBeenCalledTimes(2);
  });
});
