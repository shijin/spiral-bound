import { describe, expect, it } from "vitest";
import { encodeJson, sha256Hex, stableStringify } from "./encode";

describe("stableStringify", () => {
  it("sorts keys at every level", () => {
    expect(stableStringify({ b: 1, a: { d: 1, c: 2 } })).toBe(
      '{\n  "a": {\n    "c": 2,\n    "d": 1\n  },\n  "b": 1\n}\n',
    );
  });

  it("gives the same text whatever order the keys were added in", () => {
    expect(stableStringify({ x: 1, y: 2 })).toBe(stableStringify({ y: 2, x: 1 }));
  });

  it("keeps Indian scripts intact", () => {
    const text = new TextDecoder().decode(encodeJson({ line: "നീ எங்கே तुम" }));
    expect(text).toContain("നീ எங்கே तुम");
  });
});

describe("sha256Hex", () => {
  it("matches the published SHA-256 of 'abc'", async () => {
    expect(await sha256Hex(new TextEncoder().encode("abc"))).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });
});