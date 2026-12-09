import { afterEach, describe, expect, it, vi } from "vitest";
import type { Screenplay } from "../../core/model/screenplay";
import { buildSnapshot, isLive, labelFor, readShares, shareForReview, sharesInOrder, unshare, writeShares, type ShareRecord } from "./shares";
import { unlockPayload } from "./secrets";

const screenplay: Screenplay = {
  titlePage: { title: "The Last Ferry", authors: ["Shijin", ""], draftLabel: "First draft" },
  elements: [
    { id: "fade", type: "transition", content: [{ text: "FADE IN:" }] },
    { id: "h1", type: "sceneHeading", content: [{ text: "EXT. JETTY - NIGHT" }] },
    { id: "a1", type: "action", content: [{ text: "Rain on black water." }] },
    { id: "h2", type: "sceneHeading", content: [{ text: "INT. TICKET HUT - CONTINUOUS" }], sceneNumber: "2A" },
    { id: "d2", type: "dialogue", content: [{ text: "നീ എവിടെ ആയിരുന്നു?" }] },
  ],
};

const record = (over: Partial<ShareRecord> = {}): ShareRecord => ({
  id: "abc123def456",
  kind: "script",
  sceneId: null,
  label: "Whole script",
  note: "",
  linkKey: "k".repeat(43),
  passcode: "123456",
  ownerToken: "t".repeat(43),
  createdAt: "2026-12-09T05:00:00.000Z",
  expiresAt: "2027-01-08T05:00:00.000Z",
  deletedAt: null,
  ...over,
});

afterEach(() => vi.unstubAllGlobals());

describe("what a reviewer receives", () => {
  it("holds the whole script with scene numbers, title and writer", () => {
    const snap = buildSnapshot(screenplay, { kind: "script" }, "  Reading Thursday ", "Untitled");
    expect(snap.ok && snap.value).toMatchObject({
      v: 1,
      kind: "script",
      title: "The Last Ferry",
      writer: "Shijin",
      note: "Reading Thursday",
      sceneNumbers: { h1: "1", h2: "2A" },
    });
    expect(snap.ok && snap.value.elements).toHaveLength(5);
  });

  it("holds only the chosen scene, keeping its number from the whole script", () => {
    const snap = buildSnapshot(screenplay, { kind: "scene", sceneId: "h2" }, "", "Untitled");
    expect(snap.ok && snap.value.elements.map((e) => e.id)).toEqual(["h2", "d2"]);
    expect(snap.ok && snap.value.sceneNumbers).toEqual({ h2: "2A" });
    expect(buildSnapshot(screenplay, { kind: "scene", sceneId: "gone" }, "", "x")).toEqual({ ok: false, error: "no-scene" });
  });

  it("labels the share the way My shares lists it", () => {
    expect(labelFor(screenplay, { kind: "script" }, "First draft")).toBe("Whole script · First draft");
    expect(labelFor(screenplay, { kind: "scene", sceneId: "h1" })).toBe("Scene 1 · EXT. JETTY - NIGHT");
  });
});

describe("sharing and deleting", () => {
  it("uploads a locked copy and returns a record that can unlock it", async () => {
    let sent: Record<string, unknown> = {};
    vi.stubGlobal("fetch", vi.fn(async (_url: string, init: RequestInit) => {
      sent = JSON.parse(init.body as string) as Record<string, unknown>;
      return new Response(JSON.stringify({ id: "newShare1234", expiresAt: "2027-02-07T05:00:00Z" }));
    }));
    const result = await shareForReview({ screenplay, scope: { kind: "scene", sceneId: "h1" }, days: 60, note: "", fallbackTitle: "x" });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value).toMatchObject({ id: "newShare1234", kind: "scene", sceneId: "h1", label: "Scene 1 · EXT. JETTY - NIGHT", deletedAt: null });
    expect(sent.p_days).toBe(60);
    expect(sent.p_passcode).toBe(result.value.passcode);
    expect(String(sent.p_payload)).not.toContain("JETTY");
    const opened = await unlockPayload(String(sent.p_payload), result.value.linkKey, result.value.passcode);
    expect(opened.ok && (opened.value as { elements: unknown[] }).elements).toHaveLength(2);
  });

  it("marks a share deleted, also when the service says it is already gone", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ error: "gone" }))));
    const now = new Date("2026-12-10T00:00:00Z");
    expect(await unshare(record(), now)).toEqual({ ok: true, value: record({ deletedAt: now.toISOString() }) });
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("offline"); }));
    expect(await unshare(record(), now)).toEqual({ ok: false, error: "offline" });
  });
});

describe("the writer's list of shares", () => {
  it("is kept in the project and read back", () => {
    const entries = writeShares(new Map(), [record()]);
    expect(readShares(entries)).toEqual([record()]);
  });

  it("puts live shares first, newest first", () => {
    const now = new Date("2026-12-20T00:00:00Z");
    const old = record({ id: "old", createdAt: "2026-12-01T00:00:00Z" });
    const fresh = record({ id: "fresh", createdAt: "2026-12-15T00:00:00Z" });
    const deleted = record({ id: "deleted", createdAt: "2026-12-18T00:00:00Z", deletedAt: "2026-12-19T00:00:00Z" });
    const expired = record({ id: "expired", expiresAt: "2026-12-19T00:00:00Z" });
    expect(isLive(expired, now)).toBe(false);
    expect(sharesInOrder([old, deleted, fresh, expired], now).map((s) => s.id)).toEqual(["fresh", "old", "deleted", "expired"]);
  });
});
