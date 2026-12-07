import { expect, test } from "@playwright/test";

// Types a short exchange using only the keyboard and checks that every
// line became the right screenplay element.
test("write a scene with only the keyboard", async ({ page }) => {
  await page.goto("/");
  const lines = page.locator(".sp-page > p");
  await expect(lines.first()).toBeVisible();
  const before = await lines.count();

  // The demo scene ends with an empty action line. Start there.
  await lines.last().click();
  await page.keyboard.press("End");

  await page.keyboard.type("MEERA");
  await page.keyboard.press("Tab"); // action -> character
  await page.keyboard.press("Enter"); // character -> dialogue
  await page.keyboard.type("We are late.");
  await page.keyboard.press("Enter"); // dialogue -> action
  await page.keyboard.type("She runs.");
  await page.keyboard.press("Enter");
  await page.keyboard.type("INT. FERRY DECK - NIGHT");
  await page.keyboard.press("Alt+1"); // action -> scene heading

  await expect(lines).toHaveCount(before + 3);
  const typed = lines.nth(before - 1);
  await expect(typed).toHaveAttribute("data-type", "character");
  await expect(typed).toHaveText("MEERA");
  await expect(lines.nth(before)).toHaveAttribute("data-type", "dialogue");
  await expect(lines.nth(before + 1)).toHaveAttribute("data-type", "action");
  await expect(lines.nth(before + 2)).toHaveAttribute("data-type", "sceneHeading");
});
