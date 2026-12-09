import { expect, test } from "@playwright/test";

test("keyboard users can skip the rail and close a side panel with Escape", async ({ page, browserName }) => {
  // Safari only moves Tab to links when the writer turns that on, so the skip link is checked elsewhere.
  test.skip(browserName === "webkit", "Safari skips links on Tab by default");
  await page.goto("/");
  await expect(page.locator(".sp-page").first()).toBeVisible();

  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to the script" });
  await expect(skip).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator(".sp-page").first()).toBeFocused();

  await page.getByRole("button", { name: "Glossary", exact: true }).click();
  const glossary = page.getByRole("complementary", { name: "Glossary" });
  await glossary.getByRole("button", { name: "Close glossary" }).focus();
  await page.keyboard.press("Escape");
  await expect(glossary).toHaveCount(0);
  await expect(page.locator(".sp-page").first()).toBeFocused();
});
