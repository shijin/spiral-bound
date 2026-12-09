import { expect, test } from "@playwright/test";

test("the story's theme is kept, and scenes marked in the Scene Lab are gathered", async ({ page }) => {
  await page.goto("/");
  const cards = page.locator("[data-testid=scene-card] > button:first-of-type");
  await expect(cards).toHaveCount(2);

  // Mark the second scene as challenging the theme, in the Scene Lab.
  await cards.nth(1).click();
  await page.getByRole("button", { name: "Scene Lab", exact: true }).click();
  const lab = page.getByRole("complementary", { name: "Scene Lab" });
  const strip = lab.getByRole("region", { name: "This scene in the story" });
  await strip.getByRole("button", { name: "Challenges it" }).click();
  await expect(strip.getByRole("button", { name: "Challenges it" })).toHaveAttribute("aria-pressed", "true");
  // Not a lettered section, so the Lab's own progress does not count it.
  await expect(lab.getByTestId("lab-progress")).toHaveText("0 of 6 started");

  // The Story page holds the theme in the writer's words.
  await page.getByRole("button", { name: "Story", exact: true }).click();
  const theme = page.getByRole("region", { name: "Theme" });
  await theme.getByLabel("Central theme").fill("What we owe the people we leave behind.");
  await theme.getByLabel("Thematic question").fill("Can you return what you took?");
  await theme.getByLabel("MEERA's view of the theme").fill("You pay it back, whatever it costs.");
  await expect(theme.getByTestId("theme-marks")).toHaveText("Marked in Scene Lab: 0 explore it · 1 challenge it · 1 not marked");

  // Kept after the app is opened again.
  await expect(page.getByText(/Saved on this computer/)).toBeVisible({ timeout: 10_000 });
  await page.reload();
  await page.getByRole("button", { name: "Story", exact: true }).click();
  await expect(theme.getByLabel("Central theme")).toHaveValue("What we owe the people we leave behind.");
  await expect(theme.getByLabel("MEERA's view of the theme")).toHaveValue("You pay it back, whatever it costs.");

  // A marked scene opens in the script, with the Scene Lab beside it.
  await theme.getByRole("list", { name: "Scenes that challenge it" }).getByRole("button").click();
  await expect(page.getByRole("complementary", { name: "Scene Lab" })).toBeVisible();
  await expect(
    page.getByRole("complementary", { name: "Scene Lab" }).getByRole("button", { name: "Challenges it" }),
  ).toHaveAttribute("aria-pressed", "true");
});

test("each scene gets a story day in the Scene Lab, shown on the Story timeline", async ({ page }) => {
  await page.goto("/");
  const cards = page.locator("[data-testid=scene-card] > button:first-of-type");
  await expect(cards).toHaveCount(2);

  // The first scene: Day 1, at night.
  await cards.nth(0).click();
  await page.getByRole("button", { name: "Scene Lab", exact: true }).click();
  const strip = page.getByRole("complementary", { name: "Scene Lab" }).getByRole("region", { name: "This scene in the story" });
  await strip.getByLabel("Day number").fill("1");
  await strip.getByLabel("Time of day").selectOption("night");
  await expect(page.getByTestId("day-status")).toHaveText("Day 1 · Night");

  // The second scene offers the day before it.
  await cards.nth(1).click();
  await expect(strip.getByLabel("Day number")).toHaveValue("");
  await strip.getByRole("button", { name: "Next day (Day 2)" }).click();
  await expect(strip.getByLabel("Day number")).toHaveValue("2");

  // The Story page shows both, and can show them in story order.
  await page.getByRole("button", { name: "Story", exact: true }).click();
  const timeline = page.getByRole("region", { name: "Timeline" });
  await expect(timeline.getByTestId("timeline-count")).toContainText("2 of 2 scenes have a story day");
  await expect(timeline.getByTestId("timeline-scene").first()).toContainText("Day 1");
  await timeline.getByRole("radio", { name: "Story order" }).click();
  await expect(timeline.getByTestId("timeline-scene").nth(1)).toContainText("Day 2");
});

test("a story deadline shows how many days are left at each scene", async ({ page }) => {
  await page.goto("/");
  const cards = page.locator("[data-testid=scene-card] > button:first-of-type");
  await expect(cards).toHaveCount(2);

  // A deadline on Day 3, with what is at stake.
  await page.getByRole("button", { name: "Story", exact: true }).click();
  const clock = page.getByRole("region", { name: "Ticking clock" });
  await clock.getByRole("button", { name: "+ Add a deadline" }).click();
  await clock.getByLabel("What the deadline is").fill("The last ferry");
  await clock.getByLabel("Day of The last ferry").fill("3");
  await clock.getByLabel("If The last ferry is missed, outside").fill("The child stays in Vypin.");
  await clock.getByLabel("Escalation").fill("Strike rumours, then police at the jetty.");

  // The first scene happens on Day 1.
  await page.getByRole("button", { name: "Script", exact: true }).click();
  await cards.nth(0).click();
  await page.getByRole("button", { name: "Scene Lab", exact: true }).click();
  const strip = page.getByRole("complementary", { name: "Scene Lab" }).getByRole("region", { name: "This scene in the story" });
  await strip.getByLabel("Day number").fill("1");
  await expect(strip.getByRole("list", { name: "Ticking clock" })).toContainText("The last ferry2 days left");
  await expect(page.getByTestId("day-status")).toHaveText("Day 1 · 2 days left");

  // The timeline says the same, and the clock is kept.
  await page.getByRole("button", { name: "Story", exact: true }).click();
  await expect(page.getByRole("region", { name: "Timeline" }).getByTestId("days-left").first()).toHaveText("2 days left");
  await expect(page.getByText(/Saved on this computer/)).toBeVisible({ timeout: 10_000 });
  await page.reload();
  await page.getByRole("button", { name: "Story", exact: true }).click();
  await expect(clock.getByLabel("Day of The last ferry")).toHaveValue("3");
  await expect(clock.getByLabel("Escalation")).toHaveValue("Strike rumours, then police at the jetty.");
});
