import { describe, expect, it } from "vitest";
import {
  CHARGE_SUFFIX,
  LAB_SECTIONS,
  SCENE_LAB_ENTRY,
  changeAnswer,
  changeExtraCast,
  changeMomentum,
  castOfScene,
  readSceneLab,
  sceneProgress,
  sectionLetter,
  sectionProgress,
  writeSceneLab,
} from "./sceneLab";

const NOW = "2026-12-08T10:00:00.000Z";

describe("scene lab answers", () => {
  it("round trip through the project entries", () => {
    let lab = changeAnswer(new Map(), "s1", "acr.action", "Get the bag across", NOW);
    lab = changeAnswer(lab, "s1", "value.opens", "Trust", NOW);
    const entries = writeSceneLab(new Map(), lab);
    expect(entries.get(SCENE_LAB_ENTRY)).toEqual({
      items: [{ id: "s1", answers: { "acr.action": "Get the bag across", "value.opens": "Trust" }, updatedAt: NOW }],
    });
    expect(readSceneLab(entries).get("s1")?.answers["acr.action"]).toBe("Get the bag across");
  });

  it("removes an answer that is cleared, and leaves out scenes with nothing written", () => {
    let lab = changeAnswer(new Map(), "s1", "acr.action", "Run", NOW);
    lab = changeAnswer(lab, "s1", "acr.action", "  ", NOW);
    expect(lab.get("s1")?.answers).toEqual({});
    expect(writeSceneLab(new Map(), lab).get(SCENE_LAB_ENTRY)).toEqual({ items: [] });
  });

  it("keeps answers for deleted scenes, unknown questions and unreadable items", () => {
    const odd = { id: "x", answers: "not a record" };
    const entries = new Map<string, unknown>([
      [SCENE_LAB_ENTRY, { items: [{ id: "gone", answers: { "old.question": "Kept" } }, odd] }],
    ]);
    const lab = changeAnswer(readSceneLab(entries), "s1", "acr.reversal", "Turns", NOW);
    const written = writeSceneLab(entries, lab);
    expect(readSceneLab(written).get("gone")?.answers["old.question"]).toBe("Kept");
    expect((written.get(SCENE_LAB_ENTRY) as { items: unknown[] }).items).toContainEqual(odd);
  });
});

describe("progress", () => {
  const value = LAB_SECTIONS.find((s) => s.id === "value")!;

  it("counts a charge on its own as an answer", () => {
    expect(sectionProgress({ id: "s", answers: { ["value.opens" + CHARGE_SUFFIX]: "+" } }, value).answered).toBe(1);
  });

  it("counts sections started, never a score", () => {
    const none = sceneProgress(undefined);
    expect(none.count).toBe(0);
    expect(none.total).toBe(LAB_SECTIONS.length);
    const some = sceneProgress({ id: "s", answers: { "acr.action": "Run", "elle.enter": "Late" } });
    expect(some.count).toBe(2);
    expect(some.started[0]).toBe(true);
  });

  it("every question has a unique key and every section a letter", () => {
    const keys = LAB_SECTIONS.flatMap((s) => s.fields.map((f) => f.key));
    expect(new Set(keys).size).toBe(keys.length);
    expect(LAB_SECTIONS.map((_, i) => sectionLetter(i)).join("")).toBe("ABCDEF");
  });
});

describe("character momentum", () => {
  const el = (id: string, type: string, text: string) =>
    ({ id, type, content: [{ text }] }) as never;
  const elements = [
    el("h1", "sceneHeading", "INT. FERRY - NIGHT"),
    el("c1", "character", "Meera"),
    el("d1", "dialogue", "Hello."),
    el("c2", "character", "ARJUN (O.S.)"),
    el("c3", "character", "MEERA (CONT'D)"),
    el("h2", "sceneHeading", "EXT. JETTY - NIGHT"),
    el("c4", "character", "RAVI"),
  ];

  it("lists who speaks in the scene, in order, then the writer's additions", () => {
    expect(castOfScene(elements, "h1")).toEqual(["MEERA", "ARJUN"]);
    expect(castOfScene(elements, "h1", ["BOATMAN", "ARJUN"])).toEqual(["MEERA", "ARJUN", "BOATMAN"]);
    expect(castOfScene(elements, "h2")).toEqual(["RAVI"]);
    expect(castOfScene(elements, "missing")).toEqual([]);
  });

  it("keeps answers per character and counts characters started", () => {
    let lab = changeMomentum(new Map(), "h1", "Meera", "carriesIn", "Guilt", NOW);
    lab = changeMomentum(lab, "h1", "MEERA", "active.wound", "1", NOW);
    lab = changeMomentum(lab, "h1", "Arjun", "change", "  ", NOW);
    const entry = readSceneLab(writeSceneLab(new Map(), lab)).get("h1");
    expect(entry?.momentum?.MEERA).toEqual({ carriesIn: "Guilt", "active.wound": "1" });
    const momentum = LAB_SECTIONS.find((s) => s.kind === "momentum")!;
    expect(sectionProgress(entry, momentum).answered).toBe(1);
    expect(sceneProgress(entry).count).toBe(1);
  });

  it("taking an added character out keeps what was written about them", () => {
    let lab = changeExtraCast(new Map(), "h1", "Boatman", true, NOW);
    lab = changeMomentum(lab, "h1", "BOATMAN", "carriesIn", "Fear", NOW);
    lab = changeExtraCast(lab, "h1", "boatman", false, NOW);
    expect(lab.get("h1")?.extraCast).toEqual([]);
    expect(lab.get("h1")?.momentum?.BOATMAN?.carriesIn).toBe("Fear");
    // A scene with only an added character is still written to the file.
    const only = changeExtraCast(new Map(), "h2", "Boatman", true, NOW);
    expect(readSceneLab(writeSceneLab(new Map(), only)).get("h2")?.extraCast).toEqual(["BOATMAN"]);
  });
});
