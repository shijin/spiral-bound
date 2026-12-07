import { expect, test } from "@playwright/test";
import { PRODUCT_NAME } from "../../src/config/product";

test("keeps working offline after the first visit", async ({ page, context, browserName }) => {
  test.skip(browserName !== "chromium", "Playwright can only test service workers in Chromium");
  await page.goto("/");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole("heading", { name: PRODUCT_NAME, exact: true })).toBeVisible();
  await expect(page.locator(".sp-page").first()).toBeVisible();
});