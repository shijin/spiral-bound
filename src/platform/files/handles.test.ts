import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { newId } from "../../core/model/ids";
import { openDatabase, type SpiralDatabase } from "../storage/db";
import { forgetFileHandle, recallFileTarget, rememberFileHandle } from "./handles";

// Real file handles only exist in Chromium. A plain object stands in for one,
// which is enough to prove the storage round trip.
const fakeHandle = { kind: "file", name: "The Last Ferry.spiral" } as unknown as FileSystemFileHandle;

let db: SpiralDatabase;
beforeEach(() => {
  db = openDatabase(`test-${newId()}`);
});
afterEach(async () => {
  await db.delete();
});

describe("file handles", () => {
  it("remembers which file a project was saved to", async () => {
    const projectId = newId();
    await rememberFileHandle(db, projectId, fakeHandle);
    const recalled = await recallFileTarget(db, projectId);
    expect(recalled.ok && recalled.value).toMatchObject({ kind: "handle", name: "The Last Ferry.spiral" });
  });

  it("returns null for a project never saved to a file", async () => {
    expect(await recallFileTarget(db, newId())).toEqual({ ok: true, value: null });
  });

  it("forgets a handle on request", async () => {
    const projectId = newId();
    await rememberFileHandle(db, projectId, fakeHandle);
    await forgetFileHandle(db, projectId);
    expect(await recallFileTarget(db, projectId)).toEqual({ ok: true, value: null });
  });
});