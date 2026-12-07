import { expect, test } from "@playwright/test";

// Page breaks are drawn on the sheet, one fewer than the number of pages,
// and every page has the same height on screen.
test("page breaks and numbers appear on the sheet", async ({ page }) => {
  await page.goto("/?long");
  await expect(page.getByText("Page 1 of 135")).toBeVisible({ timeout: 15_000 });
  await expect(page.locator(".sp-break")).toHaveCount(134);
  await expect(page.locator('.sp-break[data-page="2"] .sp-break-top')).toHaveText("2.");

  const tops = await page.locator(".sp-break-gap").evaluateAll((els) =>
    els.slice(0, 5).map((e) => e.getBoundingClientRect().top + window.scrollY),
  );
  const pitches = tops.slice(1).map((y, i) => Math.round(y - (tops[i] ?? 0)));
  // 11 inches of paper plus the gap, at 96 pixels to the inch.
  for (const p of pitches) expect(p).toBeGreaterThanOrEqual(1083);
  for (const p of pitches) expect(p).toBeLessThanOrEqual(1087);
});
