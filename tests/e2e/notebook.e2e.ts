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

test("notes are written, tied to a scene, found again and kept", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".sp-page > p").first()).toBeVisible();
  await page.getByRole("button", { name: "Notebook" }).click();
  const list = page.getByRole("complementary", { name: "Notes" });

  await page.getByRole("button", { name: "New note" }).click();
  await page.getByLabel("Note title").fill("Ferry timetable");
  await page.getByLabel("Note kind").selectOption("research");
  await page.getByLabel("Note about").selectOption({ label: "2. INT. FERRY - CONTINUOUS" });
  await page.getByLabel("Note text").fill("The last ferry from Fort Kochi leaves at 9:30.");
  await expect(list.getByRole("button", { name: /Ferry timetable/ })).toContainText("Research · 2. INT. FERRY");

  // A second note about the whole story.
  await page.getByRole("button", { name: "New note" }).click();
  await page.getByLabel("Note text").fill("Theme: leaving is also a kind of staying.");
  await expect(list.getByRole("listitem")).toHaveCount(2);

  // Narrowing the list.
  await page.getByLabel("Show notes about").selectOption({ label: "2. INT. FERRY - CONTINUOUS" });
  await expect(list.getByRole("listitem")).toHaveCount(1);
  await page.getByLabel("Show notes about").selectOption("");
  await page.getByLabel("Search notes").fill("staying");
  await expect(list.getByRole("listitem")).toHaveCount(1);
  await expect(list.getByRole("button", { name: /Theme: leaving/ })).toBeVisible();

  // Kept with the project.
  await expect.poll(() => storedEntry(page, "notes/notes.json"), { timeout: 10_000 }).toContain("also a kind of staying");
  await page.reload();
  await page.getByRole("button", { name: "Notebook" }).click();
  await list.getByRole("button", { name: /Ferry timetable/ }).click();
  await expect(page.getByLabel("Note text")).toHaveValue("The last ferry from Fort Kochi leaves at 9:30.");

  // Deleting asks first.
  await page.getByRole("button", { name: "Delete note" }).click();
  await page.getByRole("button", { name: "Yes, delete" }).click();
  await expect(list.getByRole("listitem")).toHaveCount(1);
});
