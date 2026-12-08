import { expect, test } from "@playwright/test";

test("start a new script, switch between scripts, and come back to the last one", async ({ page }) => {
  await page.goto("/");
  const script = page.locator(".sp-page").first();
  await expect(script).toContainText("FORT KOCHI JETTY");
  await page.locator(".sp-page > p").last().click();
  await page.keyboard.press("End");
  await page.keyboard.type(" Ferry notes.");

  await page.getByRole("button", { name: "My Stories" }).click();
  await page.getByLabel("Title", { exact: true }).fill("Night Crossing");
  await page.getByLabel("Paper").selectOption("a4");
  await page.getByRole("button", { name: "Create" }).click();

  // A fresh, empty script with its title on the title page.
  await expect(script).not.toContainText("FORT KOCHI JETTY");
  await script.click();
  await page.keyboard.type("INT. BOATHOUSE - NIGHT");
  await page.getByRole("button", { name: "Title page" }).click();
  await expect(page.locator("#tp-title")).toHaveValue("Night Crossing");

  // Both scripts are listed, and each opens with its own text.
  await page.getByRole("button", { name: "My Stories" }).click();
  const recent = page.getByRole("region", { name: "Recent scripts" });
  await expect(recent.getByRole("button", { name: /^Night Crossing/ })).toBeVisible();
  await recent.getByRole("button", { name: /^The Last Ferry/ }).click();
  await expect(script).toContainText("Ferry notes.");

  await page.getByRole("button", { name: "My Stories" }).click();
  await recent.getByRole("button", { name: /^Night Crossing/ }).click();
  await expect(script).toContainText("INT. BOATHOUSE - NIGHT");

  // Opening the app again brings back the script used last.
  await page.reload();
  await expect(page.locator(".sp-page").first()).toContainText("INT. BOATHOUSE - NIGHT");
});
