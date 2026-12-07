import { newId } from "../../core/model/ids";
import type { ElementType, ScreenplayElement } from "../../core/model/screenplay";

// A short original scene that uses all seven elements, so every margin can
// be checked by eye. Temporary, for development only.
const lines: [ElementType, string][] = [
  ["sceneHeading", "EXT. FORT KOCHI JETTY - NIGHT"],
  ["action", "Fishing nets hang against the sky. A ferry horn sounds somewhere out on the water."],
  ["action", "MEERA (30s) waits at the edge of the jetty, a cloth bag held tight against her chest."],
  ["character", "ARJUN"],
  ["parenthetical", "(out of breath)"],
  ["dialogue", "നീ എവിടെ ആയിരുന്നു? I looked for you at the station for an hour."],
  ["character", "MEERA"],
  ["dialogue", "The last ferry leaves in ten minutes. Are you coming or not?"],
  ["shot", "CLOSE ON THE CLOTH BAG"],
  ["action", "Something inside it moves."],
  ["transition", "CUT TO:"],
  ["sceneHeading", "INT. FERRY - CONTINUOUS"],
  ["action", ""],
];

export function makeDemoElements(): ScreenplayElement[] {
  return lines.map(([type, text]) => ({
    id: newId(),
    type,
    content: text ? [{ text }] : [],
  }));
}
