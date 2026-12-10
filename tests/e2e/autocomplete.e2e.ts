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

test("a name typed on an action line is offered too, and picking it makes a character cue", async ({ page }) => {
  await page.goto("/");
  const lines = page.locator(".sp-page > p");
  await lines.last().click();
  await page.keyboard.press("End");
  await page.keyboard.press("Enter"); // a new action line
  await page.keyboard.type("ar");
  await expect(page.getByRole("option", { name: "ARJUN" })).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(lines.last()).toHaveText("ARJUN");
  await expect(lines.last()).toHaveAttribute("data-type", "character");
  // A space or "(" brings up the extensions.
  await page.keyboard.type(" (");
  await expect(page.getByRole("option", { name: "(V.O.)" })).toBeVisible();
  await page.keyboard.type("v");
  await page.keyboard.press("Enter");
  await expect(lines.last()).toHaveText("ARJUN (V.O.)");

  // Dialogue, then Shift+Enter carries on the same speech, and "(" makes a pause.
  await page.keyboard.press("Enter");
  await page.keyboard.type("Wait.");
  await page.keyboard.press("Shift+Enter");
  await expect(lines.last()).toHaveAttribute("data-type", "dialogue");
  await page.keyboard.type("(beat)");
  await expect(lines.last()).toHaveAttribute("data-type", "parenthetical");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Listen to me.");
  await expect(lines.last()).toHaveAttribute("data-type", "dialogue");
  await expect(lines.last()).toHaveText("Listen to me.");
});

test("a name typed earlier on an action line is offered too", async ({ page }) => {
  await page.goto("/");
  const lines = page.locator(".sp-page > p");
  await lines.last().click();
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await page.keyboard.type("KAVYA");
  await page.keyboard.press("Enter");
  await page.keyboard.type("She waits by the door.");
  await page.keyboard.press("Enter");
  await page.keyboard.type("ka");
  await expect(page.getByRole("option", { name: "KAVYA" })).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(lines.last()).toHaveText("KAVYA");
  await expect(lines.last()).toHaveAttribute("data-type", "character");
});
