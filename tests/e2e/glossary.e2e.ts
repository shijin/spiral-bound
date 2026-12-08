import { expect, test } from "@playwright/test";

// Made-up terms. The mentor's real glossary is never part of the code.
const CSV = [
  "Term,Meaning",
  'Wound,"A made-up meaning for wound, used only in this test."',
  "Lantern,A light carried by hand.",
  "Ferry,A boat that carries people across water.",
].join("\n");

test("a glossary loaded once stays, and opens beside the script and from a profile", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".sp-page > p").first()).toBeVisible();

  await page.getByRole("button", { name: "Glossary" }).click();
  const panel = page.getByRole("complementary", { name: "Glossary" });
  await panel.getByLabel("Glossary file").setInputFiles({
    name: "glossary.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(CSV),
  });
  await expect(panel.getByPlaceholder("Search 3 terms")).toBeVisible();

  // The script stays on screen beside it.
  await expect(page.locator(".sp-page")).toBeVisible();

  // Searching finds a term by name first, and by its meaning too.
  await panel.getByLabel("Search the glossary").fill("boat");
  await expect(panel.getByRole("button", { name: "Ferry" })).toBeVisible();
  await expect(panel.getByRole("button", { name: "Lantern" })).toHaveCount(0);
  await panel.getByRole("button", { name: "Ferry" }).click();
  await expect(panel.getByText("A boat that carries people across water.")).toBeVisible();

  // Opening the app again, the glossary is still there.
  await page.reload();
  await page.getByRole("button", { name: "Glossary" }).click();
  await expect(panel.getByPlaceholder("Search 3 terms")).toBeVisible();
  await page.getByRole("button", { name: "Close glossary" }).click();
  await expect(panel).toBeHidden();

  // A profile field with a glossary term can open it.
  await page.getByRole("button", { name: "Characters" }).click();
  await page.getByRole("button", { name: "What is Wound?" }).click();
  await expect(panel.getByText("A made-up meaning for wound, used only in this test.")).toBeVisible();
  await expect(page.getByRole("button", { name: "What is Want?" })).toHaveCount(0);

  // Removing it brings back the load button.
  await panel.getByRole("button", { name: "Remove" }).click();
  await expect(panel.getByText("Load glossary file")).toBeVisible();
});

test("a file that is not a glossary is explained", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Glossary" }).click();
  const panel = page.getByRole("complementary", { name: "Glossary" });
  await panel.getByLabel("Glossary file").setInputFiles({
    name: "notes.xlsx",
    mimeType: "application/octet-stream",
    buffer: Buffer.from("not a spreadsheet"),
  });
  await expect(panel.getByRole("alert")).toContainText("could not be read as a spreadsheet");
});
