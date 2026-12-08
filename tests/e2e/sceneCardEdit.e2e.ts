import { expect, test, type Page } from "@playwright/test";

// The demo project's fixed id, from src/features/project/devProject.ts.
const DEMO_ID = "00000000-0000-4000-8000-00000000d3e0";

// Reads the demo project's saved working copy straight from the browser's
// storage, so the test waits for the save itself. The "Saved" label can
// still be showing from an earlier save.
function savedCopy(page: Page): Promise<string> {
  return page.evaluate(async (id) => {
    const open = indexedDB.open("spiral-bound");
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    try {
      const get = db.transaction("workingCopies").objectStore("workingCopies").get(id);
      const row = await new Promise<unknown>((resolve, reject) => {
        get.onsuccess = () => resolve(get.result);
        get.onerror = () => reject(get.error);
      });
      return JSON.stringify(row ?? null);
    } finally {
      db.close();
    }
  }, DEMO_ID);
}

test("a card takes a synopsis and colour, moves, and the numbers can be switched on", async ({ page }) => {
  await page.goto("/");
  const scenes = page.getByRole("navigation", { name: "Scenes" });
  const cards = scenes.getByTestId("scene-card");
  await expect(cards).toHaveCount(2);

  // A synopsis and colour for the first card.
  await cards.nth(0).hover();
  await scenes.getByRole("button", { name: "Edit card 1" }).click();
  await scenes.getByLabel("Synopsis").fill("Meera decides to leave tonight.");
  await scenes.getByRole("button", { name: "Blue" }).click();
  await expect(scenes.getByRole("button", { name: "Blue" })).toHaveAttribute("aria-pressed", "true");
  await expect(cards.nth(0).getByTestId("scene-synopsis")).toHaveText("Meera decides to leave tonight.");

  // Moving it down takes the whole scene with it, in the script too.
  await scenes.getByRole("button", { name: "Move down" }).click();
  await expect(cards.nth(0)).toContainText("INT. FERRY - CONTINUOUS");
  await expect(cards.nth(1)).toContainText("EXT. FORT KOCHI JETTY - NIGHT");
  await expect(cards.nth(1).getByTestId("scene-synopsis")).toHaveText("Meera decides to leave tonight.");
  await expect(page.locator(".sp-page > *").first()).toHaveText("INT. FERRY - CONTINUOUS");

  // One undo puts it back.
  await page.keyboard.press("Control+z");
  await expect(cards.nth(0)).toContainText("EXT. FORT KOCHI JETTY - NIGHT");

  // Scene numbers in the margins.
  await scenes.getByLabel("Scene numbers").selectOption("left");
  await expect(page.locator(".sp-numbers-left")).toBeVisible();

  // All of it is kept. The project is stored whole, so once the last change
  // is in storage the synopsis is too.
  await expect.poll(() => savedCopy(page), { timeout: 10_000 }).toContain('"sceneNumbers":"left"');
  await page.reload();
  await expect(cards.nth(0).getByTestId("scene-synopsis")).toHaveText("Meera decides to leave tonight.");
  await expect(scenes.getByLabel("Scene numbers")).toHaveValue("left");
});

test("a card can be dragged into a new place", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "Drag and drop is checked in one browser; the Move buttons cover the rest.");
  await page.goto("/");
  const cards = page.getByRole("navigation", { name: "Scenes" }).getByTestId("scene-card");
  await expect(cards).toHaveCount(2);
  await cards.nth(1).dragTo(cards.nth(0), { targetPosition: { x: 40, y: 4 } });
  await expect(cards.nth(0)).toContainText("INT. FERRY - CONTINUOUS");
  await expect(page.locator(".sp-page > *").first()).toHaveText("INT. FERRY - CONTINUOUS");
});
