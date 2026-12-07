import { expect, test } from "@playwright/test";

// The layout worker runs in the browser, loads the fonts and reports pages.
test("the feature-length filler script lays out to 135 pages", async ({ page }) => {
  await page.goto("/?long");
  await expect(page.getByText(/Page \d+ of 135/)).toBeVisible({ timeout: 15_000 });
});

test("the page count follows the cursor", async ({ page }) => {
  await page.goto("/?long");
  await expect(page.getByText("Page 1 of 135")).toBeVisible({ timeout: 15_000 });
  const line = page.locator(".sp-page > p").nth(3000);
  await line.scrollIntoViewIfNeeded();
  await line.click();
  await expect(page.getByText("Page 117 of 135")).toBeVisible();
});
