import { expect, test } from "@playwright/test";
import { PRODUCT_NAME } from "../../src/config/product";

test("the app loads and shows the product name", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: PRODUCT_NAME, exact: true })).toBeVisible();
});

test("nothing is fetched from the internet, fonts included", async ({ page }) => {
  const external: string[] = [];
  page.on("request", (request) => {
    if (!["localhost", "127.0.0.1"].includes(new URL(request.url()).hostname)) external.push(request.url());
  });
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  expect(external).toEqual([]);
});

test("the theme starts dark, switches to light, and is remembered", async ({ page }) => {
  await page.goto("/");
  const html = page.locator("html");
  await expect(html).toHaveAttribute("data-theme", "dark");
  await page.getByRole("button", { name: "Theme: switch light and dark" }).click();
  await expect(html).toHaveAttribute("data-theme", "light");
  await page.reload();
  await expect(html).toHaveAttribute("data-theme", "light");
});