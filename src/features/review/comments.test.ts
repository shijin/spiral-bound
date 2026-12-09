import { describe, expect, it } from "vitest";
import { lockComment, unlockComments } from "./comments";
import { newShareSecrets } from "./secrets";
import { readSnapshot, sceneOfEach } from "./snapshot";

describe("review comments", () => {
  it("are locked on the way out and read back with the share's keys", async () => {
    const s = newShareSecrets();
    const body = await lockComment(
      { name: " Anu ", text: " Too on the nose? ", sceneId: "h1", elementId: "d1", quote: "That bag is heavier" },
      s.linkKey,
      s.passcode,
    );
    expect(body).not.toContain("nose");
    const read = await unlockComments([{ id: "c1", body, createdAt: "2026-12-09T05:00:00Z" }], s.linkKey, s.passcode);
    expect(read).toEqual([
      { id: "c1", name: "Anu", text: "Too on the nose?", sceneId: "h1", elementId: "d1", quote: "That bag is heavier", createdAt: "2026-12-09T05:00:00Z" },
    ]);
  });

  it("leaves out anything that does not unlock or read", async () => {
    const s = newShareSecrets();
    const other = newShareSecrets();
    const foreign = await lockComment({ name: "X", text: "y", sceneId: "h1", elementId: null, quote: "" }, other.linkKey, other.passcode);
    const read = await unlockComments(
      [
        { id: "c1", body: foreign, createdAt: "t" },
        { id: "c2", body: "rubbish", createdAt: "t" },
      ],
      s.linkKey,
      s.passcode,
    );
    expect(read).toEqual([]);
  });
});

describe("reading a shared snapshot", () => {
  const snapshot = {
    v: 1,
    kind: "scene",
    title: "The Last Ferry",
    writer: "Shijin",
    note: "",
    sceneNumbers: { h1: "1" },
    elements: [
      { id: "t", type: "transition", content: [{ text: "FADE IN:" }] },
      { id: "h1", type: "sceneHeading", content: [{ text: "EXT. JETTY - NIGHT" }] },
      { id: "a1", type: "action", content: [{ text: "Rain.", marks: ["italic"] }] },
    ],
  };

  it("accepts what this app shares and finds each line's scene", () => {
    const read = readSnapshot(snapshot);
    expect(read?.title).toBe("The Last Ferry");
    expect(read && [...sceneOfEach(read)]).toEqual([
      ["h1", "h1"],
      ["a1", "h1"],
    ]);
  });

  it("refuses anything else", () => {
    expect(readSnapshot({ ...snapshot, v: 2 })).toBeNull();
    expect(readSnapshot({ ...snapshot, elements: [{ id: "x", type: "song", content: [] }] })).toBeNull();
    expect(readSnapshot("hello")).toBeNull();
  });
});
