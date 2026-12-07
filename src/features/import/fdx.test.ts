// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { elementText } from "../../core/model/screenplay";
import { describeImport, readFdx } from "./fdx";

function para(type: string, ...texts: string[]): string {
  return `<Paragraph Type="${type}">${texts.join("")}<UserParagraphData/></Paragraph>`;
}
const t = (text: string, style = "") => `<Text Style="${style}">${text}</Text>`;

const SAMPLE = `<?xml version="1.0" encoding="UTF-8" standalone="no" ?>
<FinalDraft DocumentType="Script" Template="No" Version="2">
<Content>
${para("Action", t("1.", "Bold"), t(" "), t("INT. JETTY - NIGHT", "Bold"))}
${para("Action", t("Rain hammers the "), t("old", "Italic"), t(" boards."))}
${para("General", t(""))}
${para("Character", t("meera", "AllCaps"))}
${para("Parenthetical", t("(quietly)"))}
${para("Dialogue", t("നീ എവിടെ?"))}
${para("Scene Heading", t("EXT. FERRY - NIGHT"))}
${para("Character", t("ARJUN:", "AllCaps+Bold"))}
${para("Dialogue", t("Too late."))}
<Paragraph Type="General"><DualDialogue>${para("Character", t("A"))}${para("Dialogue", t("Hi."))}</DualDialogue></Paragraph>
${para("Cast List", t("MEERA, ARJUN"))}
${para("Transition", t("CUT TO:"))}
</Content>
<PageLayout><PageSize Height="11.69" Width="8.27"/></PageLayout>
<TitlePage><HeaderAndFooter/><Content>
<Paragraph Alignment="Center">${t("THE LAST FERRY")}</Paragraph>
<Paragraph Alignment="Left">${t("")}</Paragraph>
<Paragraph Alignment="Center">${t("Written by")}</Paragraph>
<Paragraph Alignment="Center">${t("A. Student")}</Paragraph>
<Paragraph Alignment="Right">${t("Second draft")}</Paragraph>
<Paragraph Alignment="Left">${t("student@example.com")}</Paragraph>
</Content></TitlePage>
<SceneNumberOptions ShowNumbersOnLeft="Yes" ShowNumbersOnRight="No"/>
</FinalDraft>`;

describe("readFdx", () => {
  const result = readFdx(SAMPLE);
  if (!result.ok) throw new Error(result.error.message);
  const { screenplay, report } = result.value;
  const lines = screenplay.elements.map((e) => `${e.type}: ${elementText(e)}`);

  it("reads each line as the right element", () => {
    expect(lines).toEqual([
      "sceneHeading: INT. JETTY - NIGHT",
      "action: Rain hammers the old boards.",
      "character: MEERA",
      "parenthetical: (quietly)",
      "dialogue: നീ എവിടെ?",
      "sceneHeading: EXT. FERRY - NIGHT",
      "character: ARJUN",
      "dialogue: Too late.",
      "character: A",
      "dialogue: Hi.",
      "action: MEERA, ARJUN",
      "transition: CUT TO:",
    ]);
  });

  it("keeps bold and italic", () => {
    expect(screenplay.elements[0]?.content).toEqual([{ text: "INT. JETTY - NIGHT", marks: ["bold"] }]);
    expect(screenplay.elements[1]?.content[1]).toEqual({ text: "old", marks: ["italic"] });
  });

  it("keeps typed scene numbers and letters the rest", () => {
    expect(screenplay.elements.filter((e) => e.type === "sceneHeading").map((e) => e.sceneNumber)).toEqual(["1", "1A"]);
    expect(result.ok && result.value.sceneNumbers).toBe("left");
  });

  it("gives every element its own id", () => {
    expect(new Set(screenplay.elements.map((e) => e.id)).size).toBe(screenplay.elements.length);
  });

  it("reads paper size and title page", () => {
    expect(result.ok && result.value.pageSpec).toBe("a4");
    expect(screenplay.titlePage).toEqual({
      title: "THE LAST FERRY",
      credit: "Written by",
      authors: ["A. Student"],
      draftLabel: "Second draft",
      contact: "student@example.com",
    });
  });

  it("reports what it changed", () => {
    expect(report).toMatchObject({ scenes: 2, headingsFromAction: 1, cuesFixed: 1, dualDialogue: 1, unknownTypes: ["Cast List"] });
    const message = describeImport("THE LAST FERRY", report);
    expect(message).toContain("2 scenes");
    expect(message).toContain("like 1A");
    expect(message).toContain("Dual dialogue");
  });
});

describe("readFdx refuses", () => {
  it.each([
    ["plain text", "INT. HOUSE - DAY"],
    ["another XML file", "<svg></svg>"],
    ["an empty script", '<FinalDraft Version="2"><Content></Content></FinalDraft>'],
  ])("%s", (_name, text) => {
    const result = readFdx(text);
    expect(result.ok).toBe(false);
  });
});
