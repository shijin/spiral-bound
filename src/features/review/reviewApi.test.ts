import { afterEach, describe, expect, it, vi } from "vitest";
import { REVIEW_KEY, REVIEW_URL } from "../../config/review";
import { addComment, createShare, deleteShare, listComments, openShare } from "./reviewApi";

function answer(body: unknown, status = 200) {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify(body), { status }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => vi.unstubAllGlobals());

describe("review service calls", () => {
  it("creates a share with the publishable key and named arguments", async () => {
    const fetchMock = answer({ id: "abc123def456", expiresAt: "2027-01-08T00:00:00Z" });
    const result = await createShare({ passcode: "123456", ownerToken: "t".repeat(43), payload: "v1.x", days: 30 });
    expect(result).toEqual({ ok: true, value: { id: "abc123def456", expiresAt: "2027-01-08T00:00:00Z" } });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`${REVIEW_URL}/rest/v1/rpc/review_create_share`);
    expect((init.headers as Record<string, string>).apikey).toBe(REVIEW_KEY);
    expect(JSON.parse(init.body as string)).toEqual({ p_passcode: "123456", p_owner_token: "t".repeat(43), p_payload: "v1.x", p_days: 30 });
  });

  it("turns the service's error words into known errors", async () => {
    answer({ error: "no-access" });
    expect(await openShare("abc123def456", "000000")).toEqual({ ok: false, error: "no-access" });
    answer({ error: "gone" });
    expect(await listComments("abc123def456", { ownerToken: "t" })).toEqual({ ok: false, error: "gone" });
    answer({ error: "something-new" });
    expect(await addComment("abc123def456", "123456", "v1.x")).toEqual({ ok: false, error: "server" });
  });

  it("reports offline when the request never arrives", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("Failed to fetch"); }));
    expect(await deleteShare("abc123def456", "t")).toEqual({ ok: false, error: "offline" });
  });

  it("reports a server error for a bad status or an odd answer", async () => {
    answer({ message: "boom" }, 500);
    expect(await openShare("abc123def456", "123456")).toEqual({ ok: false, error: "server" });
    answer({ payload: 5 });
    expect(await openShare("abc123def456", "123456")).toEqual({ ok: false, error: "server" });
  });

  it("sends the owner token, not a passcode, when the writer checks comments", async () => {
    const fetchMock = answer({ comments: [{ id: "c1", body: "v1.y", createdAt: "2026-12-09T00:00:00Z" }, { bad: true }] });
    const result = await listComments("abc123def456", { ownerToken: "tok" });
    expect(result).toEqual({ ok: true, value: [{ id: "c1", body: "v1.y", createdAt: "2026-12-09T00:00:00Z" }] });
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(init.body as string)).toEqual({ p_id: "abc123def456", p_passcode: null, p_owner_token: "tok" });
  });
});
