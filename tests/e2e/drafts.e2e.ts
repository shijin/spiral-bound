import { expect, test } from "@playwright/test";

test("keep a named draft, look at it, and restore it", async ({ page }) => {
  await page.goto("/");
  const script = page.locator(".sp-page").first();
  await page.locator(".sp-page > p").last().click();
  await page.keyboard.press("End");
  await page.keyboard.type(" First version.");

  await page.getByRole("button", { name: "Drafts" }).click();
  await page.getByLabel("Name for this draft").fill("Table read");
  await page.getByRole("button", { name: "Keep as draft" }).click();
  const named = page.getByTestId("draft").filter({ hasText: "Table read" });
  await expect(named).toBeVisible();

  await page.getByRole("button", { name: "Script" }).click();
  await page.locator(".sp-page > p").last().click();
  await page.keyboard.press("End");
  await page.keyboard.type(" Second version.");

  await page.getByRole("button", { name: "Drafts" }).click();
  await named.getByRole("button", { name: "Look" }).click();
  const preview = page.getByTestId("draft-preview");
  await expect(preview).toContainText("First version.");
  await expect(preview).not.toContainText("Second version.");

  await named.getByRole("button", { name: "Restore" }).click();
  await expect(script).toContainText("First version.");
  await expect(script).not.toContainText("Second version.");

  // Restoring kept the newer script as a draft, so nothing was lost.
  await page.getByRole("button", { name: "Drafts" }).click();
  const before = page.getByTestId("draft").filter({ hasText: "Before restoring" });
  await before.getByRole("button", { name: "Look" }).click();
  await expect(preview).toContainText("Second version.");
});
