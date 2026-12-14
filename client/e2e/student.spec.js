import { test, expect } from "@playwright/test";
import { USERS, installApiMocks, seedSession } from "./support/mockApi.js";

test("student dashboard shows profile chip, verified/pending points, and ledger badges", async ({
  page,
}) => {
  await installApiMocks(page, { user: USERS.student });
  await seedSession(page, { user: USERS.student });

  await page.goto("/student");

  const chip = page.getByTestId("profile-verification-chip");
  await expect(chip).toBeVisible();
  await expect(chip).toContainText("Needs correction");
  await expect(chip).toContainText("Add your section to your profile.");

  const pointsSection = page.getByTestId("section-points-progress");
  await expect(pointsSection).toContainText("Verified");
  await expect(pointsSection).toContainText("20");
  await expect(pointsSection).toContainText("Pending verification");
  await expect(pointsSection).toContainText("10");
  await expect(pointsSection).toContainText("Attendee points");
  await expect(pointsSection).toContainText("Volunteer points");
  await expect(pointsSection).toContainText("35");
  await expect(page.getByTestId("volunteer-applications-section")).toContainText("No volunteer applications yet");

  const trail = page.getByTestId("section-your-trail");
  await expect(trail.getByText("Verified by Proctor")).toBeVisible();
  await expect(trail.getByText("Pending Proctor Verification")).toBeVisible();
  await expect(trail.getByText("Rejected by Proctor")).toBeVisible();
  await expect(trail.getByText("Certificate is unreadable.")).toBeVisible();

  const bodyText = await page.locator("body").innerText();
  expect(bodyText).not.toContain("meera.rao");
  expect(bodyText).not.toContain("Dr. Meera Rao");
});
