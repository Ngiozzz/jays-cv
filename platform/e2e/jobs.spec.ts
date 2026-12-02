import { expect, test } from "@playwright/test";
import { removeTestCompanies, removeTestJobs, removeTestStaff, signInAs } from "./staff";

test.afterAll(async () => {
  await removeTestJobs("Test Accountant ");
  await removeTestCompanies("Savanna Foods");
  await removeTestStaff();
});

const title = `Test Accountant ${Date.now()}`;

test("post a job: missing details are flagged, then it publishes and can be managed", async ({ page, context }) => {
  await signInAs(context, "OWNER", "Jay Test");
  await page.goto("/admin/jobs/new");
  await page.getByRole("button", { name: "Type the job in yourself" }).click();

  // Publishing with only a title lists what's missing, and keeps what was typed
  await page.getByLabel("Job title").fill(title);
  await page.getByRole("button", { name: "Publish job" }).click();
  await expect(page.getByText("Please fix the highlighted fields")).toBeVisible();
  await expect(page.getByText("Add the company")).toBeVisible();
  await expect(page.getByLabel("Job title")).toHaveValue(title);

  // Fill in the rest; "On the website" beside the poster follows
  await page.getByRole("button", { name: "On the website" }).click();
  await page.getByLabel("Company").fill("Savanna Foods");
  await page.getByLabel("Location").fill("Nairobi");
  await expect(page.locator(".job-card")).toContainText("Savanna Foods");
  await page.getByLabel("Open until filled").check();
  await page.getByLabel("Send applications to").fill("jobs@savanna.example");
  await page.getByRole("button", { name: "Publish job" }).click();

  // Published: the WhatsApp channel post is ready to copy
  await expect(page.getByText("Live on the website now")).toBeVisible();
  await expect(page.locator(".wa-bubble")).toContainText(/SAVANNA FOODS|Savanna Foods/);
  await expect(page.locator(".wa-bubble")).toContainText("jobs@savanna.example");

  // In the list, under Live
  await page.goto("/admin/jobs");
  const row = page.getByRole("row", { name: new RegExp(title) });
  await expect(row).toBeVisible();

  // Take it off the website, then delete it, both from the row's ⋯ menu
  await row.getByLabel(`More for ${title}`).click();
  await page.getByRole("menuitem", { name: "Take off the website" }).click();
  // It leaves the Live tab once saved
  await expect(row).toHaveCount(0);
  await page.goto("/admin/jobs?status=draft");
  await expect(page.getByRole("row", { name: new RegExp(title) })).toBeVisible();
  page.once("dialog", (dialog) => dialog.accept());
  await page
    .getByRole("row", { name: new RegExp(title) })
    .getByLabel(`More for ${title}`)
    .click();
  await page.getByRole("menuitem", { name: "Delete for good" }).click();
  await expect(page.getByRole("row", { name: new RegExp(title) })).toHaveCount(0);
});

test("a writer without the 'post jobs' switch can't open the jobs screens", async ({ page, context }) => {
  await signInAs(context, "WRITER", "Grace Test");
  await page.goto("/admin");
  await expect(page.getByRole("complementary", { name: "Admin menu" }).getByText("Post a job")).toHaveCount(0);
  await page.goto("/admin/jobs/new");
  await expect(page.getByRole("heading", { name: "You don't have access to jobs" })).toBeVisible();
});
