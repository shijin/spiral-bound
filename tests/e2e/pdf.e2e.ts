import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

test("Export PDF downloads a PDF of the script", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".sp-page > p").first()).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export PDF" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("The Last Ferry.pdf");

  const bytes = await readFile(await file.path());
  const text = bytes.toString("latin1");
  expect(text.startsWith("%PDF-")).toBe(true);
  // A title page and one page of script.
  expect(text).toMatch(/\/Type \/Pages[\s\S]*?\/Count 2/);
  await expect(page.getByRole("button", { name: "Export PDF" })).toBeEnabled();
});
