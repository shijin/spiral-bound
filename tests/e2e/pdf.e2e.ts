import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

// A PDF has one /Type /Pages entry whose /Count is the number of pages.
const pageCount = (pdf: string) => Number(/\/Type \/Pages[\s\S]*?\/Count (\d+)/.exec(pdf)?.[1]);

test("Export PDF downloads the PDF where there is no save dialog", async ({ page }) => {
  // Firefox and Safari have no save dialog for web apps.
  await page.addInitScript(() => Object.assign(window, { showSaveFilePicker: undefined }));
  await page.goto("/");
  await expect(page.locator(".sp-page > p").first()).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export PDF" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("The Last Ferry.pdf");

  const text = (await readFile(await file.path())).toString("latin1");
  expect(text.startsWith("%PDF-")).toBe(true);
  // A title page and one page of script.
  expect(pageCount(text)).toBe(2);
  await expect(page.getByRole("button", { name: "Export PDF" })).toBeEnabled();
});

async function fakeSaveDialog(page: Page) {
  await page.addInitScript(() => {
    const saved: { name: string; bytes: number[] }[] = [];
    Object.assign(window, {
      testSaved: saved,
      showSaveFilePicker: (options: { suggestedName: string }) =>
        Promise.resolve({
          name: options.suggestedName,
          createWritable: () => {
            const bytes: number[] = [];
            return Promise.resolve({
              write: (data: Uint8Array) => {
                bytes.push(...data);
                return Promise.resolve();
              },
              close: () => {
                saved.push({ name: options.suggestedName, bytes });
                return Promise.resolve();
              },
            });
          },
        }),
    });
  });
}

test("Export PDF asks where to save, where the browser can", async ({ page }) => {
  await fakeSaveDialog(page);
  await page.goto("/");
  await expect(page.locator(".sp-page > p").first()).toBeVisible();
  await page.getByRole("button", { name: "Export PDF" }).click();
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { testSaved: { name: string }[] }).testSaved.map((s) => s.name)))
    .toEqual(["The Last Ferry.pdf"]);
  const start = await page.evaluate(() =>
    String.fromCharCode(...(window as unknown as { testSaved: { bytes: number[] }[] }).testSaved[0]!.bytes.slice(0, 5)),
  );
  expect(start).toBe("%PDF-");
});
