import { expect, test } from "@playwright/test";

test("scripts can be renamed, copied and removed in My Stories", async ({ page }) => {
  await page.goto("/");
  const script = page.locator(".sp-page").first();
  await page.locator(".sp-page > p").last().click();
  await page.keyboard.press("End");
  await page.keyboard.type(" Ferry notes.");

  // A second script, so the first is not the one open.
  await page.getByRole("button", { name: "My Stories" }).click();
  await page.getByLabel("Title", { exact: true }).fill("Night Crossing");
  await page.getByRole("button", { name: "Create" }).click();
  // Wait for the new script to open before going back.
  await expect(script).not.toContainText("FORT KOCHI JETTY");
  await page.getByRole("button", { name: "My Stories" }).click();
  const recent = page.getByRole("region", { name: "Recent scripts" });
  await expect(recent.getByTestId("story")).toHaveCount(2);

  // Rename the one that is open: the title page follows.
  await recent.getByRole("button", { name: "Rename Night Crossing" }).click();
  await recent.getByLabel("New title").fill("Night Crossing, Draft Two");
  await recent.getByRole("button", { name: "Rename", exact: true }).click();
  await expect(recent.getByRole("button", { name: /^Night Crossing, Draft Two/ })).toBeVisible();
  await page.getByRole("button", { name: "Title page" }).click();
  await expect(page.locator("#tp-title")).toHaveValue("Night Crossing, Draft Two");

  // Rename and copy one that is not open.
  await page.getByRole("button", { name: "My Stories" }).click();
  await recent.getByRole("button", { name: "Rename The Last Ferry" }).click();
  await recent.getByLabel("New title").fill("Last Ferry");
  await recent.getByRole("button", { name: "Rename", exact: true }).click();
  await recent.getByRole("button", { name: "Duplicate Last Ferry" }).click();
  await expect(recent.getByRole("button", { name: /^Last Ferry \(copy\)/ })).toBeVisible();
  await expect(recent.getByTestId("story")).toHaveCount(3);

  // The copy has the same script, as a separate story.
  await recent.getByRole("button", { name: /^Last Ferry \(copy\)/ }).click();
  await expect(script).toContainText("Ferry notes.");

  // The open script cannot be removed; another one can, after asking.
  await page.getByRole("button", { name: "My Stories" }).click();
  await expect(recent.getByRole("button", { name: "Remove Last Ferry (copy)" })).toBeDisabled();
  await recent.getByRole("button", { name: "Remove Night Crossing, Draft Two" }).click();
  await expect(recent.getByRole("alert")).toContainText("never saved to a file");
  await recent.getByRole("button", { name: "Yes, remove" }).click();
  await expect(recent.getByTestId("story")).toHaveCount(2);
  await expect(recent.getByRole("button", { name: /^Night Crossing/ })).toHaveCount(0);
});
