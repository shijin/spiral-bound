import { expect, test } from "@playwright/test";

// Smart input in a real browser: INT. becomes a scene heading, and one
// Ctrl+Z (Cmd+Z on Mac) takes the guess back without losing the text.
test("INT. becomes a scene heading, and one undo takes it back", async ({ page }) => {
  await page.goto("/");
  const lines = page.locator(".sp-page > p");
  await expect(lines.first()).toBeVisible();

  const last = lines.last();
  await last.click();
  await page.keyboard.press("End");
  await page.keyboard.type("int.");
  await expect(last).toHaveAttribute("data-type", "sceneHeading");

  await page.keyboard.press("ControlOrMeta+z");
  await expect(last).toHaveAttribute("data-type", "action");
  await expect(last).toHaveText("int.");

  await page.keyboard.type(" HOUSE");
  await expect(last).toHaveText("int. HOUSE");
});

test("an opening bracket on an empty dialogue line becomes a parenthetical", async ({ page }) => {
  await page.goto("/");
  const lines = page.locator(".sp-page > p");
  await expect(lines.first()).toBeVisible();

  await lines.last().click();
  await page.keyboard.press("End");
  await page.keyboard.type("MEERA");
  await page.keyboard.press("Tab"); // character
  await page.keyboard.press("Enter"); // dialogue
  await page.keyboard.type("(");
  await expect(lines.last()).toHaveAttribute("data-type", "parenthetical");
});
