import { describe, expect, it } from "vitest";
import { fromBase64Url, lockPayload, newShareSecrets, readShareLink, shareLink, toBase64Url, unlockPayload } from "./secrets";

describe("share secrets", () => {
  it("makes a six digit passcode and two long random tokens", () => {
    const s = newShareSecrets();
    expect(s.passcode).toMatch(/^[0-9]{6}$/);
    expect(s.linkKey).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(s.ownerToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(newShareSecrets().linkKey).not.toBe(s.linkKey);
  });

  it("round trips base64url", () => {
    const bytes = new Uint8Array([0, 1, 250, 251, 252, 253, 254, 255]);
    expect(Array.from(fromBase64Url(toBase64Url(bytes)))).toEqual(Array.from(bytes));
  });
});

describe("locking a payload", () => {
  const value = { title: "The Last Ferry", lines: ["रात", "രാത്രി", "இரவு", "EXT. JETTY - NIGHT"] };

  it("unlocks with the same link key and passcode, Indian scripts intact", async () => {
    const s = newShareSecrets();
    const locked = await lockPayload(value, s.linkKey, s.passcode);
    expect(locked.startsWith("v1.")).toBe(true);
    expect(locked).not.toContain("Ferry");
    const opened = await unlockPayload(locked, s.linkKey, s.passcode);
    expect(opened).toEqual({ ok: true, value });
  });

  it("refuses a wrong passcode, a wrong link key or damaged text", async () => {
    const s = newShareSecrets();
    const locked = await lockPayload(value, s.linkKey, s.passcode);
    const other = newShareSecrets();
    const wrongCode = s.passcode === "000000" ? "000001" : "000000";
    expect(await unlockPayload(locked, s.linkKey, wrongCode)).toEqual({ ok: false, error: "cannot-unlock" });
    expect(await unlockPayload(locked, other.linkKey, s.passcode)).toEqual({ ok: false, error: "cannot-unlock" });
    expect(await unlockPayload(locked.slice(0, -4) + "AAAA", s.linkKey, s.passcode)).toEqual({ ok: false, error: "cannot-unlock" });
    expect(await unlockPayload("nonsense", s.linkKey, s.passcode)).toEqual({ ok: false, error: "cannot-unlock" });
  });
});

describe("share links", () => {
  it("puts the secret after the # and reads it back", () => {
    const s = newShareSecrets();
    const link = shareLink("https://example.github.io/spiral-bound/#old", "AbC123xyz-_q", s.linkKey);
    expect(link).toBe(`https://example.github.io/spiral-bound/#r/AbC123xyz-_q.${s.linkKey}`);
    expect(readShareLink(new URL(link).hash)).toEqual({ id: "AbC123xyz-_q", linkKey: s.linkKey });
  });

  it("ignores hashes that are not review links", () => {
    expect(readShareLink("")).toBeNull();
    expect(readShareLink("#r/short")).toBeNull();
    expect(readShareLink("#scene-4")).toBeNull();
  });
});
