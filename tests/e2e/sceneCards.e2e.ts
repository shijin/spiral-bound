import { expect, test } from "@playwright/test";

test("scene cards list the scenes and jump to one when clicked", async ({ page }) => {
  await page.goto("/");
  const scenes = page.getByRole("navigation", { name: "Scenes" });
  // The main button of each card; each card also has a small Edit button.
  const cards = scenes.locator("[data-testid=scene-card] > button:first-of-type");
  await expect(cards).toHaveCount(2);
  await expect(cards.nth(0)).toContainText("EXT. FORT KOCHI JETTY - NIGHT");
  await expect(cards.nth(1)).toContainText("INT. FERRY - CONTINUOUS");
  await expect(cards.nth(0)).toContainText("p. 1");

  // Clicking a card puts the cursor on that scene's heading, and marks the card.
  await cards.nth(1).click();
  await expect(page.locator(".sp-page")).toBeFocused();
  await expect(page.locator(".sp-current")).toHaveText("INT. FERRY - CONTINUOUS");
  await expect(cards.nth(1)).toHaveAttribute("aria-current", "true");

  // A new scene heading gets its own card once typing pauses.
  await page.keyboard.press("Control+End");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Alt+1");
  await page.keyboard.type("EXT. RIVER BANK - DAWN");
  await expect(cards).toHaveCount(3);
  await expect(cards.nth(2)).toContainText("EXT. RIVER BANK - DAWN");
  await expect(cards.nth(2)).toHaveAttribute("aria-current", "true");

  // The cards stay with the script view only.
  await page.getByRole("button", { name: "Title page" }).click();
  await expect(scenes).toBeHidden();
});
