import { expect, test, type Page } from "@playwright/test";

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

test("the Scene Lab follows the scene and keeps the writer's answers", async ({ page }) => {
  await page.goto("/");
  const cards = page.locator("[data-testid=scene-card] > button:first-of-type");
  await expect(cards).toHaveCount(2);

  // Opens beside the page on the scene the cursor is in.
  await cards.nth(1).click();
  await page.getByRole("button", { name: "Scene Lab", exact: true }).click();
  const lab = page.getByRole("complementary", { name: "Scene Lab" });
  await expect(lab.getByRole("heading", { name: "INT. FERRY - CONTINUOUS" })).toBeVisible();
  await expect(lab.getByTestId("lab-progress")).toHaveText(/^0 of \d+ started$/);

  // An answer counts the section as started, on the panel and on the card.
  await lab.getByLabel("Action", { exact: true }).fill("Keep the bag away from Arjun");
  await expect(lab.getByTestId("lab-progress")).toHaveText(/^1 of \d+ started$/);
  await expect(cards.nth(1).getByTestId("scene-lab-progress")).toBeVisible();
  await expect(cards.nth(0).getByTestId("scene-lab-progress")).toHaveCount(0);

  // A section further down opens, and a charge is a toggle.
  await lab.getByRole("button", { name: /^Scene value/ }).click();
  await lab.getByRole("textbox", { name: "Opens on" }).fill("Trust");
  await lab.getByRole("button", { name: "Positive: Opens on" }).click();
  await expect(lab.getByRole("button", { name: "Positive: Opens on" })).toHaveAttribute("aria-pressed", "true");

  // Another scene has its own, empty answers.
  await cards.nth(0).click();
  await expect(lab.getByRole("heading", { name: "EXT. FORT KOCHI JETTY - NIGHT" })).toBeVisible();
  await expect(lab.getByLabel("Action", { exact: true })).toHaveValue("");

  // Kept with the project, and the panel stays open after a reload.
  await expect.poll(() => storedEntry(page, "story/scene-lab.json")).toContain("Keep the bag away from Arjun");
  await page.reload();
  await cards.nth(1).click();
  await expect(lab.getByLabel("Action", { exact: true })).toHaveValue("Keep the bag away from Arjun");

  // Closing hides it; it belongs to the script view only.
  await lab.getByRole("button", { name: "Close Scene Lab" }).click();
  await expect(lab).toBeHidden();
  await page.getByRole("button", { name: "Scene Lab", exact: true }).click();
  await expect(lab).toBeVisible();
  await page.getByRole("button", { name: "Title page" }).click();
  await expect(lab).toBeHidden();
});

test("character momentum is kept for each character in the scene", async ({ page }) => {
  await page.goto("/");
  const cards = page.locator("[data-testid=scene-card] > button:first-of-type");
  await expect(cards).toHaveCount(2);
  await cards.nth(0).click();
  await page.getByRole("button", { name: "Scene Lab", exact: true }).click();
  const lab = page.getByRole("complementary", { name: "Scene Lab" });
  await lab.getByRole("button", { name: /^Character momentum/ }).click();

  // Everyone who speaks in the scene, in the order they first speak.
  const people = lab.getByRole("group", { name: "Characters in this scene" });
  await expect(people.getByRole("button")).toHaveText(["AARJUN", "MMEERA"]);
  await people.getByRole("button", { name: "MEERA" }).click();
  await expect(people.getByRole("button", { name: "MEERA" })).toHaveAttribute("aria-pressed", "true");

  await lab.getByRole("button", { name: "Wound in play" }).click();
  await expect(lab.getByRole("button", { name: "Wound in play" })).toHaveAttribute("aria-pressed", "true");
  await lab.getByLabel("What do they carry in?").fill("Guilt from last night");
  await expect(lab.getByRole("button", { name: /^Character momentum/ })).toContainText("1 character");

  // Arjun has his own answers.
  await people.getByRole("button", { name: "ARJUN" }).click();
  await expect(lab.getByLabel("What do they carry in?")).toHaveValue("");
  await expect(lab.getByRole("button", { name: "Wound in play" })).toHaveAttribute("aria-pressed", "false");

  // In a scene where no one speaks, someone can be added, and taken out again.
  await cards.nth(1).click();
  await expect(lab.getByText("No one speaks in this scene yet.")).toBeVisible();
  await lab.getByLabel("Add a character with no lines").selectOption("MEERA");
  await expect(people.getByRole("button", { name: "MEERA", exact: true })).toBeVisible();
  await people.getByRole("button", { name: "Take MEERA out of this scene" }).click();
  await expect(people).toBeHidden();

  // Kept with the project.
  await expect.poll(() => storedEntry(page, "story/scene-lab.json")).toContain("Guilt from last night");
  await page.reload();
  await cards.nth(0).click();
  await lab.getByRole("button", { name: /^Character momentum/ }).click();
  await people.getByRole("button", { name: "MEERA" }).click();
  await expect(lab.getByLabel("What do they carry in?")).toHaveValue("Guilt from last night");
});

test("a line can be flagged, and the flag shows beside it without changing the script", async ({ page }) => {
  await page.goto("/");
  const line = page.locator(".sp-dialogue", { hasText: "The last ferry leaves" });
  await line.click();
  await page.getByRole("button", { name: "Scene Lab", exact: true }).click();
  const lab = page.getByRole("complementary", { name: "Scene Lab" });
  const card = lab.getByRole("region", { name: "This line" });
  await expect(card).toContainText("MEERA:");

  const flags = card.getByRole("group", { name: "Flags for this line" });
  await flags.getByRole("button", { name: "Builds subtext" }).click();
  await flags.getByRole("button", { name: "Creates pushback" }).click();
  await expect(flags.getByRole("button", { name: "Builds subtext" })).toHaveAttribute("aria-pressed", "true");
  // Shown in checklist order, whatever order they were set in.
  await expect(line).toHaveAttribute("data-flags", "Pushback · Subtext");
  await expect(line).toHaveText("The last ferry leaves in ten minutes. Are you coming or not?");

  await flags.getByRole("button", { name: "Creates pushback" }).click();
  await expect(line).toHaveAttribute("data-flags", "Subtext");

  // A scene heading has no flags.
  await page.locator(".sp-sceneHeading").first().click();
  await expect(card).toBeHidden();

  // Kept with the project.
  await expect.poll(() => storedEntry(page, "story/line-flags.json")).toContain("subtext");
  await page.reload();
  await expect(page.locator(".sp-dialogue", { hasText: "The last ferry leaves" })).toHaveAttribute("data-flags", "Subtext");
});

test("the Scene Lab overview shows every scene's notes and opens a scene", async ({ page }) => {
  await page.goto("/");
  const cards = page.locator("[data-testid=scene-card] > button:first-of-type");
  await expect(cards).toHaveCount(2);

  // A flag in the first scene, and answers in the second.
  await page.locator(".sp-dialogue", { hasText: "The last ferry leaves" }).click();
  await page.getByRole("button", { name: "Scene Lab", exact: true }).click();
  const lab = page.getByRole("complementary", { name: "Scene Lab" });
  await lab.getByRole("group", { name: "Flags for this line" }).getByRole("button", { name: "Builds subtext" }).click();
  await cards.nth(1).click();
  await expect(lab.getByRole("heading", { name: "INT. FERRY - CONTINUOUS" })).toBeVisible();
  await lab.getByLabel("Action", { exact: true }).fill("Keep the bag away from Arjun");
  await lab.getByRole("button", { name: /^Scene value/ }).click();
  await lab.getByRole("textbox", { name: "Opens on" }).fill("Trust");
  await lab.getByRole("button", { name: "Positive: Opens on" }).click();
  await lab.getByRole("button", { name: "Negative: Closes on" }).click();

  await page.getByRole("button", { name: "Scene Lab overview" }).click();
  await expect(lab).toBeHidden();
  await expect(page.getByTestId("lab-scenes-started")).toHaveText("1 of 2 scenes started.");
  const rows = page.getByTestId("lab-row");
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0).getByTestId("lab-flags")).toHaveText("1");
  await expect(rows.nth(0).getByTestId("lab-cell-acr")).toHaveAttribute("data-started", "false");
  await expect(rows.nth(1).getByTestId("lab-cell-acr")).toHaveAttribute("data-started", "true");
  await expect(rows.nth(1).getByTestId("lab-value")).toContainText("Trust");
  await expect(page.getByRole("button", { name: "Scene 2: opens positive, closes negative" })).toBeVisible();

  // The filter shows only scenes with notes, or only those without.
  await page.getByRole("button", { name: "Not started" }).click();
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText("EXT. FORT KOCHI JETTY - NIGHT");
  await page.getByRole("button", { name: "Started", exact: true }).click();
  await expect(rows).toHaveCount(1);

  // A scene opens in the script, with the Scene Lab beside it.
  await rows.first().getByRole("button", { name: "INT. FERRY - CONTINUOUS" }).click();
  await expect(lab.getByRole("heading", { name: "INT. FERRY - CONTINUOUS" })).toBeVisible();
  await expect(lab.getByLabel("Action", { exact: true })).toHaveValue("Keep the bag away from Arjun");
});
