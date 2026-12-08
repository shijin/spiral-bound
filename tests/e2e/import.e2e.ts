import { expect, test } from "@playwright/test";

const t = (text: string, style = "") => `<Text Style="${style}">${text}</Text>`;
const para = (type: string, text: string) => `<Paragraph Type="${type}">${text}</Paragraph>`;

const FDX = `<?xml version="1.0" encoding="UTF-8" standalone="no" ?>
<FinalDraft DocumentType="Script" Version="2"><Content>
${para("Action", t("1.", "Bold") + t(" ") + t("INT. BOATHOUSE - NIGHT", "Bold"))}
${para("Action", t("Lanterns sway."))}
${para("Character", t("MEERA"))}
${para("Dialogue", t("We wait for the tide."))}
${para("Scene Heading", t("EXT. RIVER - NIGHT"))}
${para("Action", t("The ferry drifts."))}
</Content>
<TitlePage><Content>
<Paragraph Alignment="Center">${t("Tide Line")}</Paragraph>
<Paragraph Alignment="Center">${t("Written by")}</Paragraph>
<Paragraph Alignment="Center">${t("A. Student")}</Paragraph>
</Content></TitlePage></FinalDraft>`;

test("import a Final Draft script as a new script", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".sp-page").first()).toContainText("FORT KOCHI JETTY");

  await page.getByRole("button", { name: "My Stories" }).click();
  await page.getByLabel("Script file to import").setInputFiles({
    name: "tide-line.fdx",
    mimeType: "application/xml",
    buffer: Buffer.from(FDX, "utf8"),
  });

  const script = page.locator(".sp-page").first();
  await expect(script).toContainText("The ferry drifts.");
  await expect(script.locator("p.sp-sceneHeading").first()).toHaveText("INT. BOATHOUSE - NIGHT");
  await expect(script.locator("p.sp-character")).toHaveText("MEERA");
  await expect(page.getByText('Imported "Tide Line": 2 scenes.')).toBeVisible();

  await page.getByRole("button", { name: "Title page" }).click();
  await expect(page.locator("#tp-title")).toHaveValue("Tide Line");

  // It is kept in the browser and listed with the other scripts.
  await page.reload();
  await expect(page.locator(".sp-page").first()).toContainText("The ferry drifts.");
  await page.getByRole("button", { name: "My Stories" }).click();
  await expect(page.getByRole("region", { name: "Recent scripts" }).getByRole("button", { name: /^Tide Line/ })).toBeVisible();
});

test("import a Fountain script", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "My Stories" }).click();
  const fountain = "Title: River Song\n\nEXT. RIVER - DAWN\n\nMist on the water.\n\nMEERA\nIt is time.\n";
  await page.getByLabel("Script file to import").setInputFiles({
    name: "river-song.fountain",
    mimeType: "text/plain",
    buffer: Buffer.from(fountain, "utf8"),
  });
  const script = page.locator(".sp-page").first();
  await expect(script).toContainText("Mist on the water.");
  await expect(script.locator("p.sp-sceneHeading")).toHaveText("EXT. RIVER - DAWN");
  await expect(script.locator("p.sp-character")).toHaveText("MEERA");
  await expect(script.locator("p.sp-dialogue")).toHaveText("It is time.");
  await expect(page.getByText('Imported "River Song": 1 scene.')).toBeVisible();
});
