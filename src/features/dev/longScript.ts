import type { ElementType, ScreenplayElement } from "../../core/model/screenplay";

// A made-up feature-length script for the speed test (P1.5). About 150
// scenes and 3,600 elements, roughly 120 pages. The text is filler, mixed
// with Malayalam, Tamil and Hindi lines so Indic shaping is part of the load.
// Ids are fixed, so every run is the same. Temporary, for development only.

const PLACES = ["JETTY", "FERRY", "MARKET", "TEA SHOP", "OFFICE", "TERRACE", "BUS STAND", "HOSPITAL CORRIDOR", "TEMPLE STEPS", "KITCHEN"];
const PEOPLE = ["ARJUN", "MEERA", "ASHOK", "JANKI", "RAVI", "BABU"];
const ACTION = [
  "Rain drums on the tin roof. Somewhere a radio plays an old film song, badly tuned.",
  "The crowd parts for a moment, then closes again. Nobody looks up.",
  "A ceiling fan turns slowly, pushing the warm air from one side of the room to the other.",
  "Footsteps on the stairs. A door opens, then shuts. Silence again.",
];
const LINES = [
  "I told you already. I am not going back there, not tonight and not tomorrow.",
  "ക്ഷമിക്കണം, ഞാൻ പറഞ്ഞത് നീ തെറ്റിദ്ധരിച്ചു.",
  "You keep saying that, but you never say why.",
  "நேற்று நடந்ததை நீ மறந்துவிட்டாயா?",
  "Fine. Then we wait.",
  "श्रद्धा रखो, सच एक दिन सामने आएगा।",
  "If the ferry is late again, we walk. I am done waiting for things that never come.",
];
const PARENS = ["(quietly)", "(not looking up)", "(beat)"];

function id(n: number): string {
  // Fixed, valid-looking UUIDs so runs are repeatable.
  return `00000000-0000-4000-8000-${n.toString(16).padStart(12, "0")}`;
}

export function makeLongScript(scenes = 150): ScreenplayElement[] {
  const out: ScreenplayElement[] = [];
  const add = (type: ElementType, text: string) => {
    out.push({ id: id(out.length + 1), type, content: [{ text }] });
  };

  for (let s = 0; s < scenes; s++) {
    const place = PLACES[s % PLACES.length] ?? "ROOM";
    add("sceneHeading", `${s % 3 === 0 ? "EXT." : "INT."} ${place} - ${s % 2 === 0 ? "DAY" : "NIGHT"}`);
    add("action", ACTION[s % ACTION.length] ?? "");
    add("action", ACTION[(s + 1) % ACTION.length] ?? "");
    for (let x = 0; x < 8; x++) {
      add("character", PEOPLE[(s + x) % PEOPLE.length] ?? "SOMEONE");
      if ((s + x) % 4 === 0) add("parenthetical", PARENS[x % PARENS.length] ?? "(beat)");
      add("dialogue", LINES[(s * 3 + x) % LINES.length] ?? "");
      if (x % 3 === 2) add("action", ACTION[(s + x) % ACTION.length] ?? "");
    }
    if (s % 5 === 4) add("transition", "CUT TO:");
  }
  return out;
}
