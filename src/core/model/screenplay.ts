import type { Id } from "./ids";

export const ELEMENT_TYPES = [
  "sceneHeading",
  "action",
  "character",
  "parenthetical",
  "dialogue",
  "transition",
  "shot",
] as const;
export type ElementType = (typeof ELEMENT_TYPES)[number];

export const MARKS = ["bold", "italic", "underline"] as const;
export type Mark = (typeof MARKS)[number];

export type TextRun = {
  readonly text: string;
  readonly marks?: readonly Mark[];
};

export type ScreenplayElement = {
  readonly id: Id;
  readonly type: ElementType;
  readonly content: readonly TextRun[];
  /** Locked scene number such as "12A". Absent means numbered automatically. */
  readonly sceneNumber?: string | null;
  /** Reserved for dual dialogue. Ignored until it is built. */
  readonly dual?: "left" | "right";
};

export type TitlePage = {
  readonly title?: string;
  readonly credit?: string;
  readonly authors: readonly string[];
  readonly source?: string;
  readonly draftLabel?: string;
  readonly draftDate?: string;
  readonly contact?: string;
  readonly notes?: string;
};

export type Screenplay = {
  readonly titlePage: TitlePage;
  readonly elements: readonly ScreenplayElement[];
};

export function elementText(element: ScreenplayElement): string {
  return element.content.map((run) => run.text).join("");
}

/** A scene as a slice of the element list. endIndex is exclusive. */
export type SceneSpan = {
  readonly id: Id;
  readonly startIndex: number;
  readonly endIndex: number;
};

// Scenes are derived from scene headings rather than stored, so they can never
// disagree with the script. Elements before the first heading (such as an
// opening FADE IN:) belong to no scene.
export function deriveScenes(elements: readonly ScreenplayElement[]): SceneSpan[] {
  const scenes: SceneSpan[] = [];
  elements.forEach((element, index) => {
    if (element.type !== "sceneHeading") return;
    const previous = scenes.at(-1);
    if (previous) scenes[scenes.length - 1] = { ...previous, endIndex: index };
    scenes.push({ id: element.id, startIndex: index, endIndex: elements.length });
  });
  return scenes;
}