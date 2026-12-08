import { describe, expect, it } from "vitest";
import { elementText } from "../../core/model/screenplay";
import { parseEmphasis, readFountain } from "./fountain";

const SAMPLE = `Title: The Last Ferry
Credit: Written by
Author: A. Student
Contact:
    student@example.com
    Kochi

FADE IN:

EXT. JETTY - NIGHT #1#

Rain hammers the *old* boards. [[a note to self]]

MEERA (V.O.)
(quietly)
We wait
for the tide.

@നീല
നീ എവിടെ?

.FLASHBACK - THE BOATHOUSE

!INT. is what the sign says.

/* cut this
ARJUN
Gone.
*/

ARJUN:
**Too** late.

CUT TO:

> THE END <

# Act one
= A synopsis
===
>FADE OUT.
`;

describe("readFountain", () => {
  const result = readFountain(SAMPLE);
  if (!result.ok) throw new Error(result.error.message);
  const { screenplay, report } = result.value;
  const lines = screenplay.elements.map((e) => `${e.type}: ${elementText(e)}`);

  it("reads each line as the right element", () => {
    expect(lines).toEqual([
      "action: FADE IN:",
      "sceneHeading: EXT. JETTY - NIGHT",
      "action: Rain hammers the old boards.",
      "character: MEERA (V.O.)",
      "parenthetical: (quietly)",
      "dialogue: We wait for the tide.",
      "character: നീല",
      "dialogue: നീ എവിടെ?",
      "sceneHeading: FLASHBACK - THE BOATHOUSE",
      "action: INT. is what the sign says.",
      "character: ARJUN",
      "dialogue: Too late.",
      "transition: CUT TO:",
      "action: THE END",
      "transition: FADE OUT.",
    ]);
  });

  it("keeps emphasis, scene numbers and the title page", () => {
    expect(screenplay.elements[2]?.content).toEqual([{ text: "Rain hammers the " }, { text: "old", marks: ["italic"] }, { text: " boards." }]);
    expect(screenplay.elements[1]?.sceneNumber).toBe("1");
    expect(result.ok && result.value.sceneNumbers).toBe("both");
    expect(screenplay.titlePage).toEqual({
      title: "The Last Ferry",
      credit: "Written by",
      authors: ["A. Student"],
      contact: "student@example.com\nKochi",
    });
    expect(report).toMatchObject({ cuesFixed: 1, dialogueJoined: 1 });
  });

  it("refuses an empty file", () => {
    expect(readFountain("Title: Nothing\n\n").ok).toBe(false);
  });
});

describe("parseEmphasis", () => {
  it("reads bold, italic, underline and escapes", () => {
    expect(parseEmphasis("***both*** _under_ \\*star\\* 5 * 3")).toEqual([
      { text: "both", marks: ["bold", "italic"] },
      { text: " " },
      { text: "under", marks: ["underline"] },
      { text: " *star* 5 * 3" },
    ]);
  });
});
