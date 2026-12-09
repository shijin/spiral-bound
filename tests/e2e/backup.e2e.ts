import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

async function makeSecondStory(page: Page) {
  await page.getByRole("button", { name: "My Stories" }).click();
  await page.getByLabel("Title", { exact: true }).fill("Night Crossing");
  await page.getByRole("button", { name: "Create" }).click();
  await expect(page.locator(".sp-page").first()).not.toContainText("FORT KOCHI JETTY");
  await page.getByRole("button", { name: "My Stories" }).click();
}

test("Back up all stories downloads one file that Restore brings back", async ({ page }) => {
  await page.goto("/");
  await page.locator(".sp-page > p").last().click();
  await page.keyboard.press("End");
  await page.keyboard.type(" Backed up words.");
  await makeSecondStory(page);

  const backups = page.getByRole("region", { name: "Backups" });
  await expect(backups.getByTestId("last-backup")).toHaveText("No backup yet.");
  const downloading = page.waitForEvent("download");
  await backups.getByRole("button", { name: "Back up all stories" }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toMatch(/^Spiral Bound backup \d{4}-\d{2}-\d{2}\.zip$/);
  await expect(backups.getByTestId("last-backup")).toContainText("Last backup: today");
  const zipPath = await download.path();
  // File names inside a zip are stored as plain text.
  const listing = new TextDecoder("latin1").decode(readFileSync(zipPath));
  expect(listing).toContain("The Last Ferry.spiral");
  expect(listing).toContain("Night Crossing.spiral");

  // Lose a story, then bring it back from the backup.
  const recent = page.getByRole("region", { name: "Recent scripts" });
  await recent.getByRole("button", { name: "Remove The Last Ferry" }).click();
  await recent.getByRole("button", { name: "Yes, remove" }).click();
  await expect(recent.getByTestId("story")).toHaveCount(1);

  await backups.getByLabel("Backup file to restore").setInputFiles(zipPath);
  await expect(page.getByText("Brought back 1 story.")).toBeVisible();
  await expect(page.getByText("1 story already here")).toBeVisible();
  await expect(recent.getByTestId("story")).toHaveCount(2);
  await recent.getByRole("button", { name: /^The Last Ferry/ }).click();
  await expect(page.locator(".sp-page").first()).toContainText("Backed up words.");
});

test("a chosen folder gets a copy of every story", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "Only Chrome and Edge can write to a folder");
  // The real folder dialog cannot be clicked by a test, so this stands in for it.
  await page.addInitScript(() => {
    const files = new Map<string, number>();
    const folder = {
      kind: "directory",
      name: "Backups",
      queryPermission: () => Promise.resolve("granted"),
      requestPermission: () => Promise.resolve("granted"),
      getFileHandle: (name: string) =>
        Promise.resolve({
          createWritable: () => {
            let size = 0;
            return Promise.resolve({
              write: (data: Uint8Array) => {
                size += data.length;
                return Promise.resolve();
              },
              close: () => {
                files.set(name, size);
                return Promise.resolve();
              },
            });
          },
        }),
      removeEntry: (name: string) => {
        files.delete(name);
        return Promise.resolve();
      },
    };
    Object.assign(window, { testFolder: files, showDirectoryPicker: () => Promise.resolve(folder) });
  });
  await page.goto("/");
  await page.locator(".sp-page > p").last().click();
  await page.keyboard.press("End");
  await page.keyboard.type(" Copied words.");
  await makeSecondStory(page);
  const backups = page.getByRole("region", { name: "Backups" });
  await backups.getByRole("button", { name: "Choose a folder…" }).click();
  await expect(backups.getByTestId("folder-status")).toHaveText("Copies are kept in the folder “Backups”.");
  const copied = await page.evaluate(() => [...(window as unknown as { testFolder: Map<string, number> }).testFolder.keys()].sort());
  expect(copied).toEqual(["Night Crossing.spiral", "The Last Ferry.spiral"]);
  await expect(backups.getByTestId("last-backup")).toContainText("Last backup: today");

  await backups.getByRole("button", { name: "Stop copying" }).click();
  await expect(backups.getByRole("button", { name: "Choose a folder…" })).toBeVisible();
});

test("a gentle reminder shows after a week without a backup", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-12-01T10:00:00") });
  await page.goto("/");
  await page.locator(".sp-page > p").last().click();
  await page.keyboard.press("End");
  await page.keyboard.type(" A week of work.");
  // Let the autosave land before the clock jumps.
  await page.clock.runFor(3000);
  await expect(page.getByRole("status", { name: "Backup reminder" })).toHaveCount(0);

  await page.clock.setSystemTime(new Date("2026-12-09T10:00:00"));
  await page.reload();
  const reminder = page.getByRole("status", { name: "Backup reminder" });
  await expect(reminder).toContainText("have not been backed up yet");
  await reminder.getByRole("button", { name: "Later" }).click();
  await expect(reminder).toHaveCount(0);
  await page.reload();
  await expect(page.locator(".sp-page").first()).toContainText("A week of work.");
  await expect(reminder).toHaveCount(0);
});
