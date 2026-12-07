import { expect, test, type Page } from "@playwright/test";

// The demo project's fixed id, from src/features/project/devProject.ts.
const DEMO_ID = "00000000-0000-4000-8000-00000000d3e0";

// Reads the demo project's saved working copy straight from the browser's
// storage, so the test waits for the save itself rather than for a label.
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

// The browser is killed mid-sentence, without any chance to save on the
// way out, and the text is still there when the app opens again.
test("typing survives the tab being killed", async ({ context }) => {
  let page = await context.newPage();
  await page.goto("/");
  const lines = page.locator(".sp-page > p");
  await expect(lines.first()).toBeVisible();

  await lines.last().click();
  await page.keyboard.press("End");
  await page.keyboard.type("A line that must survive.");
  await expect.poll(() => savedCopy(page), { timeout: 10_000 }).toContain("A line that must survive.");
  await expect(page.getByText(/Saved on this computer/)).toBeVisible();

  await page.close({ runBeforeUnload: false });

  page = await context.newPage();
  await page.goto("/");
  await expect(page.locator(".sp-page")).toContainText("A line that must survive.");
  await expect(page.getByText(/Restored your latest work/)).toBeVisible();
});

test("the title page is saved too", async ({ context }) => {
  let page = await context.newPage();
  await page.goto("/");
  await page.getByRole("button", { name: "Title page" }).click();
  // Must differ from the sample's own title, or nothing changes.
  await page.locator("#tp-title").fill("Night Crossing");
  await expect.poll(() => savedCopy(page), { timeout: 10_000 }).toContain("Night Crossing");

  await page.close({ runBeforeUnload: false });

  page = await context.newPage();
  await page.goto("/");
  await page.getByRole("button", { name: "Title page" }).click();
  await expect(page.locator("#tp-title")).toHaveValue("Night Crossing");
});