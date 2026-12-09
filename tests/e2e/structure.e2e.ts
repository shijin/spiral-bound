import { expect, test, type Page } from "@playwright/test";
import { strToU8, zipSync } from "fflate";

// A made-up glossary file with a Tent Pegs sheet. The mentor's real
// structure is never part of the code.
const R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const cell = (ref: string, text: string) => `<c r="${ref}" t="inlineStr"><is><t>${text}</t></is></c>`;
const sheet = (rows: string[][]) =>
  `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rows
    .map((r, i) => `<row r="${i + 1}">${r.map((t, j) => cell(`${"ABCDE"[j]}${i + 1}`, t)).join("")}</row>`)
    .join("")}</sheetData></worksheet>`;


// The demo project's fixed id, from src/features/project/devProject.ts.
const DEMO_ID = "00000000-0000-4000-8000-00000000d3e0";

// One entry of the demo project as stored in the browser, to wait for the save itself.
function storedEntry(page: Page, path: string): Promise<string> {
  return page.evaluate(
    async ([id, entry]) => {
      const open = indexedDB.open("spiral-bound");
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        open.onsuccess = () => resolve(open.result);
        open.onerror = () => reject(open.error);
      });
      try {
        const get = db.transaction("workingCopies").objectStore("workingCopies").get(id!);
        const row = await new Promise<{ contents?: { otherEntries?: Map<string, unknown> } } | undefined>(
          (resolve, reject) => {
            get.onsuccess = () => resolve(get.result as never);
            get.onerror = () => reject(get.error);
          },
        );
        return JSON.stringify(row?.contents?.otherEntries?.get(entry!) ?? null);
      } finally {
        db.close();
      }
    },
    [DEMO_ID, path],
  );
}

function glossaryWithPegs(): Buffer {
  const book = zipSync({
    "xl/workbook.xml": strToU8(
      `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${R}"><sheets><sheet name="Glossary" sheetId="1" r:id="rId1"/><sheet name="Tent Pegs" sheetId="2" r:id="rId2"/><sheet name="Short Pegs" sheetId="3" r:id="rId3"/></sheets></workbook>`,
    ),
    "xl/_rels/workbook.xml.rels": strToU8(
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="x" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="x" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="x" Target="worksheets/sheet3.xml"/></Relationships>`,
    ),
    "xl/worksheets/sheet1.xml": strToU8(
      sheet([
        ["Term", "Meaning"],
        ["Lantern", "A light carried by hand."],
      ]),
    ),
    "xl/worksheets/sheet2.xml": strToU8(
      sheet([
        ["Peg", "Act", "Position", "Meaning", "Glossary terms"],
        ["First Lantern", "1", "0", "Where the light first shows.", "Lantern"],
        ["Door Shuts", "1", "25", "No way back."],
        ["Low Tide", "2B", "75", "Everything is lost."],
      ]),
    ),
    "xl/worksheets/sheet3.xml": strToU8(
      sheet([
        ["Peg", "Act", "Meaning"],
        ["First Lantern", "1", "Where the light first shows."],
        ["Last Lantern", "3", "The light again."],
      ]),
    ),
  });
  return Buffer.from(book);
}

test("tent pegs from the glossary file can be outlined and pinned to scenes", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".sp-page > p").first()).toBeVisible();

  // Before the file is loaded, the story uses the built-in three act outline,
  // and the Structure tab points to the glossary for the mentor's templates.
  await page.getByRole("button", { name: "Structure", exact: true }).click();
  await expect(page.getByRole("radio", { name: "Three act" })).toBeChecked();
  await expect(page.getByTestId("peg-card")).toHaveCount(7);
  await page.getByRole("button", { name: "Open the Glossary" }).click();
  const glossary = page.getByRole("complementary", { name: "Glossary" });
  await glossary.getByLabel("Glossary file").setInputFiles({
    name: "glossary.xlsx",
    mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer: glossaryWithPegs(),
  });
  await expect(glossary.getByPlaceholder("Search 1 terms")).toBeVisible();
  await page.getByRole("button", { name: "Close glossary" }).click();

  // The mentor's first sheet becomes the story's template.
  await expect(page.getByRole("radio", { name: "Tent Pegs" })).toBeChecked();
  await expect(page.getByRole("radio", { name: "Short Pegs" })).toBeVisible();
  await expect(page.getByTestId("peg-card")).toHaveCount(3);
  await expect(page.getByTestId("pegs-placed")).toHaveText("0 of 3 placed.");

  // Outline a peg and pin it to the second scene.
  const door = page.getByRole("article", { name: "Door Shuts" });
  await door.getByLabel("What happens at Door Shuts").fill("Meera boards the last ferry.");
  await door.getByLabel("Scene for Door Shuts").selectOption({ index: 2 });
  await expect(page.getByTestId("pegs-placed")).toHaveText("1 of 3 placed.");

  // The explanation opens beside the cards, with its glossary terms.
  await page.getByRole("button", { name: "What is First Lantern?" }).click();
  const about = page.getByRole("complementary", { name: "About First Lantern" });
  await expect(about.getByText("Where the light first shows.")).toBeVisible();
  await about.getByRole("button", { name: "Lantern" }).click();
  await expect(glossary.getByText("A light carried by hand.")).toBeVisible();
  await page.getByRole("button", { name: "Close glossary" }).click();

  // Back in the script, the scene card wears the peg, and Go to scene lands there.
  await door.getByRole("button", { name: "Go to scene" }).click();
  await expect(page.locator(".sp-page")).toBeVisible();
  await expect(page.getByTestId("scene-peg")).toHaveText("Door Shuts");
  await expect(page.getByTestId("act-status")).toBeVisible();

  // The outline is kept with the script.
  await expect
    .poll(() => storedEntry(page, "story/structure.json"), { timeout: 10_000 })
    .toContain("Meera boards the last ferry.");
  await page.reload();
  await page.getByRole("button", { name: "Structure", exact: true }).click();
  await expect(page.getByLabel("What happens at Door Shuts")).toHaveValue("Meera boards the last ferry.");
  await expect(page.getByTestId("pegs-placed")).toHaveText("1 of 3 placed.");
});

test("a story can switch templates and make its own beats", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".sp-page > p").first()).toBeVisible();
  await page.getByRole("button", { name: "Glossary", exact: true }).click();
  const glossary = page.getByRole("complementary", { name: "Glossary" });
  await glossary.getByLabel("Glossary file").setInputFiles({
    name: "glossary.xlsx",
    mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer: glossaryWithPegs(),
  });
  await expect(glossary.getByPlaceholder("Search 1 terms")).toBeVisible();
  await page.getByRole("button", { name: "Close glossary" }).click();
  await page.getByRole("button", { name: "Structure", exact: true }).click();

  // Outline a peg, then switch: a peg with the same name keeps its outline.
  await page.getByLabel("What happens at First Lantern").fill("The jetty at night.");
  await page.getByRole("radio", { name: "Short Pegs" }).click();
  await expect(page.getByTestId("peg-card")).toHaveCount(2);
  await expect(page.getByLabel("What happens at First Lantern")).toHaveValue("The jetty at night.");

  // My own starts from a copy of a template.
  await page.getByRole("radio", { name: "My own" }).click();
  await page.getByRole("button", { name: "Copy Tent Pegs" }).click();
  const beats = page.getByRole("complementary", { name: "My own beats" });
  await expect(beats.getByTestId("own-beat")).toHaveCount(3);
  await expect(page.getByTestId("peg-card")).toHaveCount(3);

  // Renaming a beat carries its outline with it.
  const name = beats.getByLabel("Name of First Lantern");
  await name.fill("The Jetty");
  await name.press("Enter");
  await expect(page.getByLabel("What happens at The Jetty")).toHaveValue("The jetty at night.");

  // A copied beat keeps the template's explanation.
  await page.getByRole("button", { name: "What is Door Shuts?" }).click();
  await expect(page.getByRole("complementary", { name: "About Door Shuts" }).getByText("No way back.")).toBeVisible();
  await page.getByRole("button", { name: "Close", exact: true }).click();
  // Wait for it to finish closing, so nothing moves under the next clicks.
  await expect(page.getByRole("complementary", { name: "About Door Shuts" })).toHaveCount(0);

  // Add a beat, move it up, remove another.
  await beats.getByRole("button", { name: "+ Add a beat" }).click();
  await expect(beats.getByTestId("own-beat")).toHaveCount(4);
  await beats.getByRole("button", { name: "Remove Door Shuts" }).click();
  await expect(page.getByTestId("peg-card")).toHaveCount(3);
  await beats.getByRole("button", { name: "Move Beat 4 up" }).click();
  await expect(beats.getByTestId("own-beat").nth(1).getByLabel(/^Name of/)).toHaveValue("Beat 4");

  // The choice and the beats are kept with the script.
  const ownNames = async () => {
    const stored = JSON.parse(await storedEntry(page, "story/structure.json")) as {
      items?: { kind: string; own?: { name: string }[] }[];
    } | null;
    return (stored?.items?.find((i) => i.kind === "structureChoice")?.own ?? []).map((b) => b.name).join(", ");
  };
  await expect.poll(ownNames, { timeout: 10_000 }).toBe("The Jetty, Beat 4, Low Tide");
  await page.reload();
  await page.getByRole("button", { name: "Structure", exact: true }).click();
  await expect(page.getByRole("radio", { name: "My own" })).toBeChecked();
  await expect(page.getByTestId("peg-card")).toHaveCount(3);
});
