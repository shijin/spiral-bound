import { afterEach, describe, expect, it, vi } from "vitest";
import { lockComment, type ReviewComment } from "./comments";
import { checkForComments, countsByShare, lineState, mergeComments, noteFromComment, readReviewComments, setResolved, writeReviewComments, type StoredComment } from "./inbox";
import { newShareSecrets } from "./secrets";
import type { ShareRecord } from "./shares";

const comment = (over: Partial<ReviewComment> = {}): ReviewComment => ({
  id: "c1",
  name: "Anu",
  text: "Too on the nose?",
  sceneId: "h1",
  elementId: "d1",
  quote: "That bag is heavier",
  createdAt: "2026-12-09T05:00:00Z",
  ...over,
});

afterEach(() => vi.unstubAllGlobals());

describe("pulled back comments", () => {
  it("are added once, and resolving sticks when the same comments come again", () => {
    const first = mergeComments([], "s1", [comment(), comment({ id: "c2" })]);
    expect(first.added).toBe(2);
    const resolved = setResolved(first.next, "c1", "s1", true, "2026-12-10T00:00:00Z");
    const again = mergeComments(resolved, "s1", [comment(), comment({ id: "c2" }), comment({ id: "c3" })]);
    expect(again.added).toBe(1);
    expect(again.next.find((c) => c.id === "c1")?.resolvedAt).toBe("2026-12-10T00:00:00Z");
    expect(countsByShare(again.next).get("s1")).toEqual({ all: 3, open: 2 });
  });

  it("are kept in the project file", () => {
    const stored: StoredComment[] = [{ ...comment(), shareId: "s1", resolvedAt: null }];
    expect(readReviewComments(writeReviewComments(new Map(), stored))).toEqual(stored);
  });

  it("notice when the line they are about has changed or gone", () => {
    const texts = new Map([["d1", "That bag is heavier than a week's clothes."]]);
    const textOf = (id: string) => texts.get(id);
    expect(lineState(comment(), textOf)).toBe("same");
    texts.set("d1", "That bag looks heavy.");
    expect(lineState(comment(), textOf)).toBe("changed");
    expect(lineState(comment({ elementId: "gone" }), textOf)).toBe("removed");
    expect(lineState(comment({ elementId: null }), textOf)).toBe("scene");
  });

  it("become a notebook note about their scene", () => {
    const note = noteFromComment({ ...comment(), shareId: "s1", resolvedAt: null }, "2026-12-10T00:00:00Z");
    expect(note).toMatchObject({ title: "Review from Anu", about: { kind: "scene", id: "h1" } });
    expect(note.body).toBe('On "That bag is heavier"\n\nToo on the nose?');
  });
});

describe("checking for comments", () => {
  const secrets = newShareSecrets();
  const share = (id: string, over: Partial<ShareRecord> = {}): ShareRecord => ({
    id,
    kind: "script",
    sceneId: null,
    label: `Share ${id}`,
    note: "",
    ...secrets,
    createdAt: "2026-12-09T00:00:00Z",
    expiresAt: "2027-01-08T00:00:00Z",
    deletedAt: null,
    ...over,
  });

  it("asks only about live shares, with the owner token, and notes shares that are gone", async () => {
    const body = await lockComment({ name: "Anu", text: "Hi", sceneId: "h1", elementId: null, quote: "" }, secrets.linkKey, secrets.passcode);
    const asked: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (_url: string, init: RequestInit) => {
      const args = JSON.parse(init.body as string) as { p_id: string; p_owner_token: string };
      asked.push(args.p_id);
      expect(args.p_owner_token).toBe(secrets.ownerToken);
      const answer = args.p_id === "live" ? { comments: [{ id: "c1", body, createdAt: "2026-12-09T06:00:00Z" }] } : { error: "gone" };
      return new Response(JSON.stringify(answer));
    }));
    const now = new Date("2026-12-10T00:00:00Z");
    const result = await checkForComments(
      [share("live"), share("vanished"), share("deleted", { deletedAt: "2026-12-09T01:00:00Z" }), share("expired", { expiresAt: "2026-12-09T12:00:00Z" })],
      [],
      now,
    );
    expect(asked).toEqual(["live", "vanished"]);
    expect(result.added).toBe(1);
    expect(result.comments[0]).toMatchObject({ shareId: "live", name: "Anu", text: "Hi", resolvedAt: null });
    expect([...result.gone]).toEqual(["vanished"]);
    expect(result.problems).toEqual([]);
  });

  it("stops at the first share when offline, and says so once", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("offline"); }));
    const result = await checkForComments([share("a"), share("b")], [], new Date("2026-12-10T00:00:00Z"));
    expect(result.problems).toHaveLength(1);
    expect(result.problems[0]).toContain("Could not reach the review service");
  });
});
