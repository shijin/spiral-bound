import { describe, expect, it } from "vitest";
import { err, ok, type Result } from "./result";

type PageCountError = { kind: "not-a-number" } | { kind: "negative" };

// A tiny example function, used only to show how a Result is returned and read.
function parsePageCount(input: string): Result<number, PageCountError> {
  const n = Number(input);
  if (Number.isNaN(n)) return err({ kind: "not-a-number" });
  if (n < 0) return err({ kind: "negative" });
  return ok(n);
}

describe("Result", () => {
  it("carries the value on success", () => {
    expect(parsePageCount("120")).toEqual({ ok: true, value: 120 });
  });

  it("carries a typed error on failure", () => {
    const result = parsePageCount("abc");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe("not-a-number");
  });

  it("tells failure kinds apart", () => {
    expect(parsePageCount("-1")).toEqual({ ok: false, error: { kind: "negative" } });
  });
});