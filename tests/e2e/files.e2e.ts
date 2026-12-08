import { expect, test, type Page } from "@playwright/test";

// The real save and open dialogs cannot be clicked by a test, so these stand
// in for them. They keep "files" in memory and count how often a dialog opened.
async function fakeFileDialogs(page: Page) {
  await page.addInitScript(() => {
    const files = new Map<string, Uint8Array>();
    const counts = { save: 0, open: 0 };
    const handleFor = (name: string) => ({
      kind: "file",
      name,
      requestPermission: () => Promise.resolve("granted"),
      createWritable: () => {
        const parts: Uint8Array[] = [];
        return Promise.resolve({
          write: (data: Uint8Array) => {
            parts.push(new Uint8Array(data));
            return Promise.resolve();
          },
          close: () => {
            const size = parts.reduce((n, p) => n + p.length, 0);
            const all = new Uint8Array(size);
            let at = 0;
            for (const p of parts) {
              all.set(p, at);
              at += p.length;
            }
            files.set(name, all);
            return Promise.resolve();
          },
        });
      },
      getFile: () => Promise.resolve(new File([files.get(name) ?? new Uint8Array()], name)),
    });
    Object.assign(window, {
      testFiles: files,
      testCounts: counts,
      showSaveFilePicker: (options: { suggestedName: string }) => {
        counts.save += 1;
        return Promise.resolve(handleFor(options.suggestedName));
      },
      showOpenFilePicker: () => {
        counts.open += 1;
        return Promise.resolve([handleFor([...files.keys()][0] ?? "missing.spiral")]);
      },
    });
  });
}

const savedFirstBytes = (page: Page) =>
  page.evaluate(() => {
    const files = (window as unknown as { testFiles: Map<string, Uint8Array> }).testFiles;
    const bytes = files.get("The Last Ferry.spiral");
    return bytes ? [...bytes.slice(0, 2)] : null;
  });

const savedFileHasRevision = (page: Page) =>
  page.evaluate(() => {
    const files = (window as unknown as { testFiles: Map<string, Uint8Array> }).testFiles;
    const bytes = files.get("The Last Ferry.spiral");
    // File names inside a zip are stored as plain text.
    return bytes ? new TextDecoder("latin1").decode(bytes).includes("revisions/r-") : false;
  });

const dialogCounts = (page: Page) =>
  page.evaluate(() => (window as unknown as { testCounts: { save: number; open: number } }).testCounts);

test("Ctrl+S saves to a file, and Open brings that version back", async ({ page }) => {
  await fakeFileDialogs(page);
  await page.goto("/");
  const status = page.getByTestId("file-status");
  await expect(status).toHaveText("Not saved to a file yet");

  const lines = page.locator(".sp-page > p");
  await lines.last().click();
  await page.keyboard.press("End");
  await page.keyboard.type(" Saved words.");
  await page.keyboard.press("Control+s");
  await expect(status).toContainText("Saved to The Last Ferry.spiral");
  // A zip file starts with the letters PK.
  expect(await savedFirstBytes(page)).toEqual([0x50, 0x4b]);
  // The save is also kept as a checkpoint in the revision history inside the file.
  expect(await savedFileHasRevision(page)).toBe(true);

  await page.keyboard.type(" Unsaved words.");
  await expect(status).toContainText("changes not saved");

  // Saving again goes to the same file without asking where.
  await page.keyboard.press("Control+s");
  await expect(status).toContainText("Saved to The Last Ferry.spiral");
  expect((await dialogCounts(page)).save).toBe(1);

  await page.keyboard.type(" Newer words.");
  await page.getByRole("button", { name: "Open" }).click();
  // The browser has newer work than the file, so Open asks first.
  const prompt = page.getByRole("alertdialog", { name: "Newer work in this browser" });
  await expect(prompt).toBeVisible();
  await prompt.getByRole("button", { name: /Use the file/ }).click();
  await expect(prompt).toBeHidden();
  await expect(page.locator(".sp-page")).toContainText("Unsaved words.");
  await expect(page.locator(".sp-page")).not.toContainText("Newer words.");
  await expect(status).toContainText("Saved to The Last Ferry.spiral");
  await expect(page.getByText("The newer work from this browser is kept in Drafts.")).toBeVisible();

  // The cursor is in the script straight away, so typing carries on without a click.
  await expect(page.locator(".sp-page")).toBeFocused();
  await page.keyboard.type("Typed after opening. ");
  await expect(page.locator(".sp-page")).toContainText("Typed after opening.");
});

test("Open can keep the newer work in the browser instead of the file", async ({ page }) => {
  await fakeFileDialogs(page);
  await page.goto("/");
  await page.locator(".sp-page > p").last().click();
  await page.keyboard.press("End");
  await page.keyboard.press("Control+s");
  const status = page.getByTestId("file-status");
  await expect(status).toContainText("Saved to The Last Ferry.spiral");

  await page.keyboard.type(" Newer words.");
  await page.getByRole("button", { name: "Open" }).click();
  await page.getByRole("button", { name: "Keep the newer work" }).click();
  await expect(page.locator(".sp-page")).toContainText("Newer words.");
  await expect(status).toContainText("changes not saved");
  // Opening finishes a moment after the status changes, and a save pressed
  // before then is ignored. The file buttons come back when it is done.
  await expect(page.getByRole("button", { name: "Open" })).toBeEnabled();

  // The next save writes the newer work into the file that was opened.
  await page.keyboard.press("Control+s");
  await expect(status).toContainText("Saved to The Last Ferry.spiral");
  expect((await dialogCounts(page)).save).toBe(1);
});

test("Save As always asks where", async ({ page }) => {
  await fakeFileDialogs(page);
  await page.goto("/");
  await page.locator(".sp-page > p").first().click();
  await page.keyboard.press("Control+s");
  await expect(page.getByTestId("file-status")).toContainText("Saved to");
  // A save pressed while the first one is still finishing is ignored.
  await expect(page.getByRole("button", { name: "Open" })).toBeEnabled();
  await page.keyboard.press("Control+Shift+s");
  await expect.poll(async () => (await dialogCounts(page)).save).toBe(2);
});

test("without the file dialogs, Save downloads the file", async ({ page }) => {
  // Firefox and Safari have no save dialog for web apps, so the file downloads instead.
  await page.addInitScript(() => {
    Object.assign(window, { showSaveFilePicker: undefined, showOpenFilePicker: undefined });
  });
  await page.goto("/");
  await page.locator(".sp-page > p").first().click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  expect((await download).suggestedFilename()).toBe("The Last Ferry.spiral");
  await expect(page.getByTestId("file-status")).toContainText("Saved to The Last Ferry.spiral");
});
