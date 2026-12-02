import { expect, test } from "@playwright/test";
import { removeTestStaff, removeWorkOfTestStaff, signInAs } from "./staff";

test.afterAll(async () => {
  await removeWorkOfTestStaff();
  await removeTestStaff();
});

// No Claude key in tests, so the AI is in pretend mode and reads the sample posters
test("posters are read, flagged, approved or discarded, and today's channel post is built", async ({
  page,
  context,
}) => {
  test.setTimeout(180_000);
  await signInAs(context, "OWNER", "Jay Test");
  await page.goto("/admin/inbox");
  await page.getByRole("button", { name: /Load a sample batch/ }).click();

  // Reading finishes (the reading panel goes away), and the scam poster needs a look
  const show = (name: string) => page.locator(".seg").getByRole("button", { name: new RegExp(`^${name} [0-9]+`) });
  await expect
    .poll(
      async () => {
        const reading = await page.locator(".ai-reading").count();
        const all = Number((await show("All").textContent())?.replace(/[^0-9]/g, "") ?? 0);
        return reading === 0 && all === 8;
      },
      { timeout: 150_000 },
    )
    .toBe(true);
  await show("Needs a look").click();
  await page.getByRole("button", { name: /Airport jobs/ }).click();
  await expect(page.locator(".d-flag", { hasText: "Possible scam" })).toBeVisible();
  await page.getByRole("button", { name: "Discard as scam" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Discarded: Possible scam" })).toBeVisible();

  // A clean poster is approved and goes live (the job opens in a panel over the list; Esc closes it)
  await page.keyboard.press("Escape");
  await show("All").click();
  await page.getByRole("button", { name: /Accounts Assistant/ }).click();
  await expect(page.getByText("Ready to approve")).toBeVisible();
  await page.getByRole("button", { name: /Approve and publish/ }).click();
  await expect(page.getByRole("status").filter({ hasText: "Published: Accounts Assistant" })).toBeVisible();

  // Today's channel post lists it with a link to the job page
  await expect(page.getByRole("heading", { name: "Today's channel post" })).toBeVisible();
  await expect(page.locator(".bulk-post .wa-bubble")).toContainText("Accounts Assistant");
  await expect(page.locator(".bulk-post .wa-bubble")).toContainText("/jobs/accounts-assistant");

  // The discarded scam can be found under "Show them" (discarded this week)
  await page.keyboard.press("Escape");
  await page.locator(".bulk-under").getByRole("button", { name: "Show them" }).click();
  await expect(page.getByRole("button", { name: /Airport jobs/ })).toBeVisible();
});
