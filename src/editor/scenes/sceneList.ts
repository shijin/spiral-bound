import type { Node as PMNode } from "@tiptap/pm/model";
import { numberScenes } from "../../core/layout/paginate";
import type { ElementType, ScreenplayElement } from "../../core/model/screenplay";

/** What a scene card shows. */
export type SceneCard = {
  /** The scene heading's element id. */
  id: string;
  /** Position of the heading among the script's elements. */
  index: number;
  number: string;
  heading: string;
  /** The first action line of the scene, to jog the writer's memory. */
  summary: string;
  /** Page the scene starts on, once the pages are laid out. */
  page?: number;
  place: "int" | "ext" | "other";
};

/** The few facts about an element that the scene list needs. */
export type ElementLine = Pick<ScreenplayElement, "id" | "type" | "sceneNumber"> & { text: string };

const SUMMARY_LENGTH = 140;

function placeOf(heading: string): SceneCard["place"] {
  const h = heading.toUpperCase();
  if (/(^|[\s–—-])(INT\.?\s*\/\s*EXT|EXT\.?\s*\/\s*INT|I\/E)\b/.test(h)) return "other";
  if (/(^|[\s–—-])INT[.\s]/.test(h)) return "int";
  if (/(^|[\s–—-])EXT[.\s]/.test(h)) return "ext";
  return "other";
}

/** Reads the top-level elements of the editor document. */
export function linesOf(doc: PMNode): ElementLine[] {
  const lines: ElementLine[] = [];
  doc.forEach((node) => {
    lines.push({
      id: String(node.attrs.id ?? ""),
      type: node.type.name as ElementType,
      sceneNumber: (node.attrs.sceneNumber as string | null | undefined) ?? null,
      text: node.textContent,
    });
  });
  return lines;
}

/** One card per scene heading, numbered the way the PDF numbers them. */
export function listScenes(lines: readonly ElementLine[], pageOf?: ReadonlyMap<string, number>): SceneCard[] {
  const numbers = numberScenes(lines.map(({ id, type, sceneNumber }) => ({ id, type, sceneNumber, content: [] })));
  const cards: SceneCard[] = [];
  lines.forEach((line, index) => {
    const card = cards.at(-1);
    if (line.type === "sceneHeading") {
      const heading = line.text.trim().toUpperCase();
      const page = pageOf?.get(line.id);
      cards.push({
        id: line.id,
        index,
        number: numbers.get(line.id) ?? "",
        heading: heading || "New scene",
        summary: "",
        ...(page === undefined ? {} : { page }),
        place: placeOf(heading),
      });
    } else if (card && !card.summary && line.type === "action" && line.text.trim()) {
      const text = line.text.trim();
      card.summary = text.length > SUMMARY_LENGTH ? `${text.slice(0, SUMMARY_LENGTH - 1).trimEnd()}…` : text;
    }
  });
  return cards;
}

/** The scene the element at this index belongs to, if any. */
export function sceneAt(cards: readonly SceneCard[], index: number): SceneCard | undefined {
  let found: SceneCard | undefined;
  for (const card of cards) {
    if (card.index > index) break;
    found = card;
  }
  return found;
}
