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

test("scenes can be grouped into a named sequence that folds away", async ({ page }) => {
  await page.goto("/");
  const scenes = page.getByRole("navigation", { name: "Scenes" });
  const cards = scenes.getByTestId("scene-card");
  await expect(cards).toHaveCount(2);

  // Start a sequence at the second scene and name it.
  await cards.nth(1).hover();
  await scenes.getByRole("button", { name: "Edit card 2" }).click();
  await scenes.getByRole("button", { name: "Start a sequence here" }).click();
  const name = scenes.getByLabel("Sequence name");
  await expect(name).toBeFocused();
  await name.fill("On the water");
  await name.press("Enter");
  const header = scenes.getByRole("button", { name: "Sequence: On the water" });
  await expect(header).toContainText("1 scene");

  // Folding it hides its scenes; unfolding brings them back.
  await header.click();
  await expect(header).toHaveAttribute("aria-expanded", "false");
  await expect(cards).toHaveCount(1);
  await header.click();
  await expect(cards).toHaveCount(2);

  // Kept with the project.
  await expect.poll(() => storedEntry(page, "story/structure.json"), { timeout: 10_000 }).toContain("On the water");
  await page.reload();
  await expect(scenes.getByRole("button", { name: "Sequence: On the water" })).toBeVisible();

  // Removing the sequence leaves the scenes alone.
  await scenes.getByTestId("sequence").hover();
  await scenes.getByRole("button", { name: "Edit sequence On the water" }).click();
  await scenes.getByRole("button", { name: "Remove sequence" }).click();
  await expect(scenes.getByTestId("sequence")).toHaveCount(0);
  await expect(cards).toHaveCount(2);
});
