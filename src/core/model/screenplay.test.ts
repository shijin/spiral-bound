import { describe, expect, it } from "vitest";
import { newId } from "./ids";
import { deriveScenes, elementText, type ScreenplayElement } from "./screenplay";

function el(type: ScreenplayElement["type"], text: string): ScreenplayElement {
  return { id: newId(), type, content: [{ text }] };
}

describe("deriveScenes", () => {
  it("returns no scenes when there are no headings", () => {
    expect(deriveScenes([el("action", "FADE IN:")])).toEqual([]);
  });

  it("splits the script at each scene heading", () => {
    const elements = [
      el("action", "FADE IN:"),
      el("sceneHeading", "EXT. JETTY - NIGHT"),
      el("action", "Rain."),
      el("sceneHeading", "INT. FERRY - NIGHT"),
      el("dialogue", "Hello."),
    ];
    const scenes = deriveScenes(elements);
    expect(scenes).toHaveLength(2);
    expect(scenes[0]).toMatchObject({ id: elements[1]?.id, startIndex: 1, endIndex: 3 });
    expect(scenes[1]).toMatchObject({ id: elements[3]?.id, startIndex: 3, endIndex: 5 });
  });
});

describe("elementText", () => {
  it("joins runs including mixed scripts", () => {
    const element: ScreenplayElement = {
      id: newId(),
      type: "dialogue",
      content: [{ text: "നീ എവിടെ? " }, { text: "You said nine.", marks: ["italic"] }],
    };
    expect(elementText(element)).toBe("നീ എവിടെ? You said nine.");
  });
});

describe("newId", () => {
  it("gives a different ID every time", () => {
    expect(newId()).not.toBe(newId());
  });
});