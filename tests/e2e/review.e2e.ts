import { expect, test, type BrowserContext } from "@playwright/test";

// The review service is faked here, so these run offline and never touch the
// real one. Service workers are blocked: requests a worker makes slip past
// the fake in some browsers.
test.use({ serviceWorkers: "block" });

type Call = { fn: string; body: Record<string, unknown> };

/** A small stand-in for the review service, kept in memory. */
async function fakeService(context: BrowserContext): Promise<Call[]> {
  const calls: Call[] = [];
  const shares = new Map<string, { passcode: string; payload: string; comments: { id: string; body: string; createdAt: string }[] }>();
  await context.route("**/rest/v1/rpc/*", async (route) => {
    const fn = new URL(route.request().url()).pathname.split("/").pop() ?? "";
    const body = route.request().postDataJSON() as Record<string, string>;
    calls.push({ fn, body });
    const share = shares.get(body.p_id ?? "");
    let answer: unknown = { error: "server" };
    if (fn === "review_create_share") {
      const id = `fakeShare${shares.size + 100}`;
      shares.set(id, { passcode: body.p_passcode!, payload: body.p_payload!, comments: [] });
      answer = { id, expiresAt: "2027-02-07T05:00:00Z" };
    } else if (fn === "review_delete_share") {
      shares.delete(body.p_id!);
      answer = { deleted: true };
    } else if (!share) {
      answer = { error: "gone" };
    } else if (body.p_passcode !== share.passcode && !body.p_owner_token) {
      answer = { error: "no-access" };
    } else if (fn === "review_open_share") {
      answer = { payload: share.payload, createdAt: "2026-12-09T05:00:00Z", expiresAt: "2027-02-07T05:00:00Z" };
    } else if (fn === "review_add_comment") {
      const id = `c${share.comments.length + 1}`;
      share.comments.push({ id, body: body.p_body!, createdAt: new Date().toISOString() });
      answer = { id };
    } else if (fn === "review_list_comments") {
      answer = { comments: share.comments };
    }
    await route.fulfill({ contentType: "application/json", body: JSON.stringify(answer) });
  });
  return calls;
}

test("a scene is shared with a link and passcode, then deleted for good", async ({ page, context }) => {
  const calls = await fakeService(context);
  await page.goto("/");
  await expect(page.locator("[data-testid=scene-card]")).toHaveCount(2);
  await page.getByRole("button", { name: "Review", exact: true }).click();
  const form = page.getByRole("region", { name: "New share" });
  await form.getByLabel("One scene").check();
  await form.getByLabel("Scene to share").selectOption({ index: 1 });
  await form.getByRole("radio", { name: "60 days" }).click();
  await form.getByLabel(/A note for reviewers/).fill("Is this too long?");
  await form.getByRole("button", { name: "Share for review" }).click();

  const shared = page.getByRole("region", { name: "Shared" });
  await expect(shared.getByTestId("share-link")).toHaveValue(/#r\/fakeShare100\.[A-Za-z0-9_-]{43}$/);
  await expect(shared.getByTestId("share-passcode")).toHaveText(/^\d{3} \d{3}$/);

  // Only locked text left the browser.
  const create = calls.find((c) => c.fn === "review_create_share");
  expect(create?.body.p_days).toBe(60);
  expect(String(create?.body.p_payload)).toMatch(/^v1\./);
  expect(String(create?.body.p_payload)).not.toContain("Is this too long");

  const row = page.getByTestId("share");
  await expect(row).toHaveCount(1);
  await expect(row).toContainText("Scene 2 ·");

  // Kept with the project.
  await expect(page.getByText(/Saved on this computer/)).toBeVisible({ timeout: 10_000 });
  await page.reload();
  await page.getByRole("button", { name: "Review", exact: true }).click();
  await expect(page.getByTestId("share")).toContainText("Scene 2 ·");

  await page.getByRole("button", { name: "Delete now" }).click();
  await page.getByRole("button", { name: "Delete for good" }).click();
  await expect(page.getByTestId("share")).toContainText("Deleted");
  expect(calls.find((c) => c.fn === "review_delete_share")?.body.p_id).toBe("fakeShare100");
});

test("a reviewer opens the link with the passcode, reads the script and comments", async ({ page, context }) => {
  await fakeService(context);
  await page.goto("/");
  await expect(page.locator("[data-testid=scene-card]")).toHaveCount(2);
  await page.getByRole("button", { name: "Review", exact: true }).click();
  await page.getByRole("region", { name: "New share" }).getByRole("button", { name: "Share for review" }).click();
  const shared = page.getByRole("region", { name: "Shared" });
  const link = await shared.getByTestId("share-link").inputValue();
  const passcode = (await shared.getByTestId("share-passcode").textContent())!.replace(/\D/g, "");
  const wrong = passcode === "000000" ? "111111" : "000000";

  const reviewer = await context.newPage();
  await reviewer.goto(link);
  const gate = reviewer.getByRole("form", { name: "Open a shared script" });
  await gate.getByLabel("Passcode from the writer").fill(wrong);
  await gate.getByLabel(/Your name/).fill("Anu");
  await gate.getByRole("button", { name: "Open" }).click();
  await expect(reviewer.getByRole("alert")).toContainText("That passcode did not work");

  await gate.getByLabel("Passcode from the writer").fill(passcode);
  await gate.getByRole("button", { name: "Open" }).click();
  const page1 = reviewer.getByTestId("shared-page");
  await expect(page1).toBeVisible();
  // The writer's own app is not shown to the reviewer.
  await expect(reviewer.getByRole("navigation", { name: "Views" })).toHaveCount(0);

  // Comment on one line, then on the whole scene.
  await page1.getByTestId("shared-line").nth(2).click();
  const side = reviewer.getByRole("complementary", { name: "Comments" });
  await side.getByLabel("Your comment").fill("Too on the nose?");
  await side.getByRole("button", { name: "Post" }).click();
  await expect(side.getByTestId("comment")).toHaveCount(1);
  await expect(side.getByTestId("comment")).toContainText("Anu");
  await expect(side.getByTestId("comment")).toContainText("Too on the nose?");
  await expect(page1.getByLabel("1 comment")).toBeVisible();

  await side.getByRole("button", { name: "Whole scene instead" }).click();
  await side.getByLabel("Your comment").fill("Good tension.");
  await side.getByRole("button", { name: "Post" }).click();
  await expect(side.getByTestId("comment")).toHaveCount(2);
  await expect(side.getByTestId("comment").nth(1)).toContainText("whole scene");

  // A reload in the same tab opens without asking again, comments kept.
  await reviewer.reload();
  await expect(reviewer.getByRole("complementary", { name: "Comments" }).getByTestId("comment")).toHaveCount(2);
  await reviewer.close();

  // The writer pulls the comments back into their own copy.
  await page.bringToFront();
  await page.getByRole("button", { name: "Check for comments" }).click();
  await expect(page.getByRole("status")).toHaveText("2 new comments.");
  await expect(page.getByTestId("share-comments")).toHaveText("2 comments, 2 open");

  await page.getByRole("button", { name: "Script", exact: true }).click();
  await expect(page.getByTestId("open-comments")).toHaveText("2");
  // The commented line is highlighted on the writer's page, with its count in the margin.
  const mark = page.getByRole("button", { name: "1 review comment on this line" });
  await expect(mark).toHaveText("1");
  await expect(page.locator(".sp-el.sp-commented")).toHaveCount(1);
  // Pressing the count opens the comments with that line's comment picked out.
  await mark.click();
  const panel = page.getByRole("complementary", { name: "Review comments" });
  await expect(panel.locator("[data-focused=true]")).toContainText("Too on the nose?");
  await panel.getByRole("tab", { name: /All scenes/ }).click();
  const cards = panel.getByTestId("review-comment");
  await expect(cards).toHaveCount(2);
  await expect(cards.first()).toContainText("Too on the nose?");
  await cards.first().getByRole("button", { name: "Save to Notebook" }).click();
  await cards.first().getByRole("button", { name: "Resolve" }).click();
  await expect(page.getByTestId("open-comments")).toHaveText("1");
  // A resolved comment no longer marks its line.
  await expect(page.locator(".sp-comment-mark")).toHaveCount(0);

  // Checking again adds nothing twice, and the resolved one stays resolved.
  await panel.getByRole("button", { name: "Check for comments" }).click();
  await expect(panel.getByRole("status")).toHaveText("No new comments.");
  await expect(page.getByTestId("open-comments")).toHaveText("1");

  // Kept with the project, and the saved note is in the Notebook. The status
  // line already says saved from earlier, so give the next save its second.
  await page.waitForTimeout(1500);
  await expect(page.getByText(/Saved on this computer/)).toBeVisible({ timeout: 10_000 });
  await page.reload();
  await expect(page.getByTestId("open-comments")).toHaveText("1");
  await page.getByRole("button", { name: "Notebook", exact: true }).click();
  await expect(page.getByText("Review from Anu")).toBeVisible();
});
