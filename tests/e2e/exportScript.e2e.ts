import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

async function exportAs(page: Page, item: RegExp) {
  await page.getByRole("button", { name: "More export formats" }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("menuitem", { name: item }).click();
  const file = await download;
  const path = await file.path();
  return { name: file.suggestedFilename(), text: await readFile(path, "utf8") };
}

test.beforeEach(async ({ page }) => {
  // Without a save dialog the file downloads, which a test can read.
  await page.addInitScript(() => {
    Object.assign(window, { showSaveFilePicker: undefined });
  });
  await page.goto("/");
  await expect(page.locator(".sp-page")).toContainText("FORT KOCHI JETTY");
});

test("export the script as Final Draft", async ({ page }) => {
  const { name, text } = await exportAs(page, /Final Draft/);
  expect(name).toBe("The Last Ferry.fdx");
  expect(text).toContain('<FinalDraft DocumentType="Script"');
  expect(text).toContain('<Paragraph Type="Scene Heading"><Text Style="">EXT. FORT KOCHI JETTY - NIGHT</Text></Paragraph>');
});

test("export the script as Fountain", async ({ page }) => {
  const { name, text } = await exportAs(page, /Fountain/);
  expect(name).toBe("The Last Ferry.fountain");
  expect(text).toContain("Title: The Last Ferry");
  expect(text).toContain("\nEXT. FORT KOCHI JETTY - NIGHT\n");
});
