import { expect, test } from "@playwright/test";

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
  await expect(page.getByText(/Saved on this computer/)).toBeVisible({ timeout: 5_000 });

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
  await page.locator("#tp-title").fill("The Last Ferry");
  await expect(page.getByText(/Saved on this computer/)).toBeVisible({ timeout: 5_000 });

  await page.close({ runBeforeUnload: false });

  page = await context.newPage();
  await page.goto("/");
  await page.getByRole("button", { name: "Title page" }).click();
  await expect(page.locator("#tp-title")).toHaveValue("The Last Ferry");
});