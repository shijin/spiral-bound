import { expect, test } from "@playwright/test";

test("characters from the script get profiles that are kept", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".sp-page > p").first()).toBeVisible();
  await page.getByRole("button", { name: "Characters" }).click();

  // Everyone who speaks in the demo scene is listed, found from their cues.
  const list = page.getByRole("complementary", { name: "Characters" });
  await expect(list.getByRole("button", { name: /ARJUN/ })).toBeVisible();
  await expect(list.getByRole("button", { name: /MEERA/ })).toBeVisible();

  // Writing a Wound starts Meera's profile.
  await list.getByRole("button", { name: /MEERA/ }).click();
  await expect(page.getByLabel("Character name", { exact: true })).toHaveValue("MEERA");
  await expect(page.getByTestId("character-appearances")).toHaveText("Speaks in 1 scene, first in scene 1");
  await page.getByLabel("Wound").fill("Her brother drowned at this jetty.");
  await expect(list.getByRole("button", { name: /MEERA/ })).toContainText("profile started");

  // Someone with no lines yet can be added by hand.
  await page.getByLabel("New character name").fill("Ravi");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByLabel("Character name", { exact: true })).toHaveValue("Ravi");
  await expect(page.getByText("Not in the script yet").first()).toBeVisible();

  // Both stay after the app is opened again.
  await expect(page.getByText(/Saved on this computer/)).toBeVisible({ timeout: 10_000 });
  await page.reload();
  await page.getByRole("button", { name: "Characters" }).click();
  await list.getByRole("button", { name: /MEERA/ }).click();
  await expect(page.getByLabel("Wound")).toHaveValue("Her brother drowned at this jetty.");
  await list.getByRole("button", { name: /Ravi/ }).click();

  // Deleting asks first, then removes only the profile.
  await page.getByRole("button", { name: "Delete profile" }).click();
  await page.getByRole("button", { name: "Yes, delete" }).click();
  await expect(list.getByRole("button", { name: /Ravi/ })).toHaveCount(0);
  await expect(list.getByRole("button", { name: /MEERA/ })).toBeVisible();
});

test("relationships between characters are kept, with turns in story order", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".sp-page > p").first()).toBeVisible();
  await page.getByRole("button", { name: "Characters" }).click();
  await page.getByRole("tab", { name: "Relationships" }).click();

  // Start one between the two people in the demo scene.
  const form = page.getByRole("form", { name: "New relationship" });
  await form.getByLabel("First character").selectOption("MEERA");
  await form.getByLabel("Second character").selectOption("ARJUN");
  await form.getByRole("button", { name: "+ Add relationship" }).click();
  const card = page.getByRole("article", { name: "MEERA and ARJUN" });
  await expect(card).toBeVisible();

  // Kinds, the writer's own word, and what is between them.
  await card.getByRole("button", { name: "Secret" }).click();
  await expect(card.getByRole("button", { name: "Secret" })).toHaveAttribute("aria-pressed", "true");
  await card.getByLabel("Your own word for MEERA and ARJUN").fill("Debt");
  await card.getByLabel("Your own word for MEERA and ARJUN").press("Enter");
  await expect(card.getByRole("button", { name: /Debt/ })).toBeVisible();
  await card.getByLabel("What is between them").fill("Childhood friends.");

  // A turn pinned to the first scene.
  await card.getByRole("button", { name: "+ Add a turn" }).click();
  await card.getByLabel("Scene of this turn").selectOption({ index: 1 });
  await card.getByLabel("What changes").fill("Trust cracks.");
  await expect(page.getByRole("tab", { name: "Relationships (1)" })).toBeVisible();

  // Kept after the app is opened again.
  await expect(page.getByText(/Saved on this computer/)).toBeVisible({ timeout: 10_000 });
  await page.reload();
  await page.getByRole("button", { name: "Characters" }).click();
  await expect(page.getByRole("tab", { name: "Relationships (1)" })).toHaveAttribute("aria-selected", "true");
  await expect(card.getByLabel("What changes")).toHaveValue("Trust cracks.");
  await expect(card.getByLabel("What is between them")).toHaveValue("Childhood friends.");

  // Removing asks first.
  await card.getByRole("button", { name: "Remove MEERA and ARJUN" }).click();
  await card.getByRole("button", { name: "Yes, remove" }).click();
  await expect(page.getByTestId("relationship")).toHaveCount(0);
});
