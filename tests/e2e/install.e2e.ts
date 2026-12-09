import { expect, test } from "@playwright/test";

test("Chrome's install prompt is offered from the app's own Install button", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "My Stories" }).click();
  const section = page.getByRole("region", { name: "Install the app" });
  // Before the browser offers to install, the app explains the browser's own steps.
  await expect(section.getByTestId("install-state")).not.toBeEmpty();
  await expect(page.getByRole("button", { name: "Install the app" })).toHaveCount(0);

  // A test cannot make the browser offer a real install, so this stands in for its event.
  await page.evaluate(() => {
    const offer = Object.assign(new Event("beforeinstallprompt", { cancelable: true }), {
      prompt: () => {
        (window as unknown as { prompted: boolean }).prompted = true;
        return Promise.resolve();
      },
      userChoice: Promise.resolve({ outcome: "accepted" }),
    });
    window.dispatchEvent(offer);
  });
  await expect(section.getByRole("button", { name: "Install Spiral Bound" })).toBeVisible();
  await page.getByRole("button", { name: "Install the app" }).click();
  expect(await page.evaluate(() => (window as unknown as { prompted?: boolean }).prompted)).toBe(true);
  // The browser shows its prompt only once, so the buttons go.
  await expect(page.getByRole("button", { name: "Install the app" })).toHaveCount(0);
  await expect(section.getByRole("button", { name: "Install Spiral Bound" })).toHaveCount(0);
});

test("an installed copy from another address says how to move its stories", async ({ page }) => {
  // Pretend this window is the installed app.
  await page.addInitScript(() => {
    const real = window.matchMedia.bind(window);
    window.matchMedia = (query: string) => {
      const list = real(query);
      if (query.includes("display-mode: standalone")) Object.defineProperty(list, "matches", { value: true });
      return list;
    };
  });
  await page.goto("/");
  const banner = page.getByRole("status", { name: "Another copy of the app" });
  await expect(banner).toContainText("This installed copy runs from 127.0.0.1:4173");
  await expect(banner.getByRole("link", { name: "Open the real app" })).toHaveAttribute("href", "https://shijin.github.io/spiral-bound/");

  await page.getByRole("button", { name: "My Stories" }).click();
  await expect(page.getByRole("region", { name: "Install the app" }).getByTestId("install-state")).toContainText(
    "You are using the installed app",
  );

  await banner.getByRole("button", { name: "Hide" }).click();
  await expect(banner).toHaveCount(0);
});
