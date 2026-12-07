import { expect, test } from "@playwright/test";

// Typing "ME" in a character cue offers MEERA from the demo scene, and
// Enter picks it.
test("character names autocomplete from the script", async ({ page }) => {
  await page.goto("/");
  const lines = page.locator(".sp-page > p");
  await expect(lines.first()).toBeVisible();

  await lines.last().click();
  await page.keyboard.press("End");
  await page.keyboard.press("Tab"); // empty action -> character
  await page.keyboard.type("ME");

  const option = page.getByRole("option", { name: "MEERA" });
  await expect(option).toBeVisible();
  await page.keyboard.press("Enter");

  await expect(lines.last()).toHaveText("MEERA");
  await expect(lines.last()).toHaveAttribute("data-type", "character");
  await expect(page.getByRole("listbox")).toHaveCount(0);

  // With the list closed, Enter goes on to dialogue as usual.
  await page.keyboard.press("Enter");
  await expect(lines.last()).toHaveAttribute("data-type", "dialogue");
});
