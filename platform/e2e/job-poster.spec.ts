import { expect, test } from "@playwright/test";
import { removeTestJobs, removeTestStaff, signInAs } from "./staff";

test.afterAll(async () => {
  await removeTestJobs("Poster test ");
  await removeTestStaff();
});

// Runs with no Claude key, so the AI is in "pretend" mode and fills in the Kilimall sample
test("a poster is read into the form, highlighted, and saved with the job", async ({ page, context }) => {
  await signInAs(context, "OWNER", "Jay Test");
  // Wait until the form is interactive before choosing files
  await page.goto("/admin/jobs/new", { waitUntil: "networkidle" });

  // The poster is read as soon as it's chosen, and shows large beside the form
  await page.getByLabel("Upload job poster").setInputFiles("e2e/fixtures/poster.png");
  await expect(page.getByAltText("Job poster")).toBeVisible();
  await expect(page.locator(".ai-card")).toContainText("Pretend mode");
  await expect(page.getByLabel("Company")).toHaveValue("Kilimall");
  await expect(page.getByLabel("Company")).toHaveClass(/ai-filled/);

  // Editing a field clears its highlight
  const title = `Poster test ${Date.now()}`;
  await page.getByLabel("Job title").fill(title);
  await expect(page.getByLabel("Job title")).not.toHaveClass(/ai-filled/);

  await page.getByRole("button", { name: "Publish job" }).click();
  await expect(page.getByText("Live on the website now")).toBeVisible();

  // The stored poster shows on the published page and loads (not the preview made before saving)
  const poster = page.locator('img[alt="The job poster"]:not([src^="blob:"])');
  await expect(poster).toBeVisible();
  expect(await poster.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);

  await page.getByRole("link", { name: "Edit this job" }).click();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Delete for good" }).click();
  await expect(page).toHaveURL(/deleted=1/);
});
