import { expect, test } from "@playwright/test";

// Text copied from outside the app lands in the line being written, keeping
// its type, instead of turning into new action lines.
async function pasteText(page: import("@playwright/test").Page, text: string, html = "") {
  await page.evaluate(
    ([t, h]) => {
      const data = new DataTransfer();
      data.setData("text/plain", t!);
      if (h) data.setData("text/html", h);
      const target = document.querySelector(".sp-page")!;
      target.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
    },
    [text, html],
  );
}

test("a pasted heading stays a heading, and pasted dialogue stays dialogue", async ({ page }) => {
  await page.goto("/");
  const lines = page.locator(".sp-page > p");
  await lines.last().click();
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Scene", exact: true }).click();
  await pasteText(page, "INT. POLICE STATION - DAY", '<meta charset="utf-8"><p>INT. POLICE STATION - DAY</p>');
  await expect(lines.last()).toHaveText("INT. POLICE STATION - DAY");
  await expect(lines.last()).toHaveAttribute("data-type", "sceneHeading");

  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab"); // action -> character
  await page.keyboard.type("SHEKHAR");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Enter");
  await expect(lines.last()).toHaveAttribute("data-type", "dialogue");
  await pasteText(page, "Till then, we'll keep him in our\ncustody.");
  await expect(lines.last()).toHaveText("Till then, we'll keep him in our custody.");
  await expect(lines.last()).toHaveAttribute("data-type", "dialogue");
});
