import { expect, test } from "@playwright/test";

test("a script open in one tab is read only in a second tab", async ({ context }) => {
  const first = await context.newPage();
  await first.goto("/");
  await expect(first.locator(".sp-page")).toContainText("FORT KOCHI JETTY");

  const second = await context.newPage();
  await second.goto("/");
  await expect(second.getByText("This script is open in another tab")).toBeVisible();
  await expect(second.locator(".sp-page")).toHaveAttribute("contenteditable", "false");
  await expect(second.getByRole("button", { name: "Scene", exact: true })).toBeDisabled();

  // The first tab can still write.
  await expect(first.locator(".sp-page")).toHaveAttribute("contenteditable", "true");

  // Once the first tab is closed, the second one can take over.
  await first.close();
  await second.getByRole("button", { name: "Try again" }).click();
  await expect(second.getByText("This script is open in another tab")).toBeHidden();
  await expect(second.locator(".sp-page")).toHaveAttribute("contenteditable", "true");
});
