import { test, expect } from "@playwright/test";
import {
  DETAIL,
  USERS,
  installApiMocks,
  mockGoogleSdk,
  seedSession,
} from "./support/mockApi.js";

test("proctor Google sign-in lands on /proctor with proctor-only navigation", async ({ page }) => {
  await mockGoogleSdk(page);
  await installApiMocks(page, { user: null });
  await seedSession(page, { user: null });

  await page.goto("/login");
  await expect(page.getByTestId("mock-google-button")).toBeVisible();
  await page.getByTestId("mock-google-button").click();

  await expect(page).toHaveURL(/\/proctor$/);
  await expect(page.getByRole("heading", { name: "Proctor Dashboard" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Proctor Dashboard", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Events", exact: true })).toHaveCount(0);
});

test("proctor dashboard filters, searches, and paginates through the URL", async ({ page }) => {
  await installApiMocks(page, { user: USERS.proctor });
  await seedSession(page, { user: USERS.proctor });

  await page.goto("/proctor");
  await expect(page.getByText("Page 1 of 2")).toBeVisible();
  await expect(page.getByRole("link", { name: "Ananya Sharma" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Mohit Saxena" })).toHaveCount(0);

  await page.getByRole("button", { name: "Next" }).click();
  await expect(page).toHaveURL(/page=2/);
  await expect(page.getByText("Page 2 of 2")).toBeVisible();
  await expect(page.getByRole("link", { name: "Mohit Saxena" })).toBeVisible();

  await page.locator("#filter-section").selectOption("A");
  await expect(page).toHaveURL(/section=A/);
  await expect(page).not.toHaveURL(/page=2/);
  await expect(page.getByText("Page 1 of 1")).toBeVisible();
  await expect(page.getByRole("link", { name: "Ananya Sharma" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Isha Menon" })).toHaveCount(0);

  await page.locator("#proctor-search").fill("Nikhil");
  await expect(page).toHaveURL(/search=Nikhil/);
  await expect(page.getByRole("link", { name: "Nikhil Rao" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Ananya Sharma" })).toHaveCount(0);

  await page.getByRole("link", { name: "Nikhil Rao" }).click();
  await expect(page).toHaveURL(/\/proctor\/students\/student2$/);
});

test("proctor verifies a student profile", async ({ page }) => {
  const state = await installApiMocks(page, { user: USERS.proctor });
  await seedSession(page, { user: USERS.proctor });

  await page.goto("/proctor/students/student1");
  await expect(page.getByRole("heading", { name: "Ananya Sharma" })).toBeVisible();

  await page.getByRole("button", { name: "Verify profile" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Student profile marked verified." })
  ).toBeVisible();
  expect(state.lastProfilePatch).toEqual({ status: "verified", note: null });
  await expect(page.getByText("Verified", { exact: true }).first()).toBeVisible();
});

test("proctor rejects a pending points row with a required note", async ({ page }) => {
  const state = await installApiMocks(page, { user: USERS.proctor });
  await seedSession(page, { user: USERS.proctor });

  await page.goto("/proctor/students/student1");
  const pendingRow = page.locator("article").filter({ hasText: DETAIL.ledger[0].eventId.title });
  await expect(pendingRow).toBeVisible();
  await expect(pendingRow.getByText("Volunteer", { exact: true })).toBeVisible();
  await expect(pendingRow.getByText(/4 hours worked/)).toBeVisible();

  await pendingRow.getByRole("button", { name: "Reject" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("Rejecting this entry revokes the credited points.")).toBeVisible();

  await dialog.getByRole("button", { name: "Reject and revoke points" }).click();
  await expect(dialog.getByRole("alert")).toContainText("A note is required.");

  await dialog.locator("#reject-note").fill("Certificate is missing the organiser stamp.");
  await dialog.getByRole("button", { name: "Reject and revoke points" }).click();

  await expect(
    page.getByRole("status").filter({ hasText: "Points entry rejected and the points were revoked." })
  ).toBeVisible();
  expect(state.lastLedgerPatch).toEqual({
    status: "rejected",
    note: "Certificate is missing the organiser stamp.",
  });
  await expect(page.getByText("Rejected by Proctor").first()).toBeVisible();
  await expect(page.getByText("Certificate is missing the organiser stamp.")).toBeVisible();
});

test("proctor verifies a volunteer points row using the existing verification action", async ({ page }) => {
  const state = await installApiMocks(page, { user: USERS.proctor });
  await seedSession(page, { user: USERS.proctor });

  await page.goto("/proctor/students/student1");
  const volunteerRow = page.locator("article").filter({ hasText: DETAIL.ledger[0].eventId.title });
  await expect(volunteerRow.getByText("Volunteer", { exact: true })).toBeVisible();
  await expect(volunteerRow.getByText(/evidence only/)).toBeVisible();

  await volunteerRow.getByRole("button", { name: "Verify" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Points entry verified." })
  ).toBeVisible();
  expect(state.lastLedgerPatch).toEqual({ status: "verified" });
});

test("proctor handles a 409 on points verification by reloading the row", async ({ page }) => {
  await installApiMocks(page, { user: USERS.proctor });
  await seedSession(page, { user: USERS.proctor });

  await page.route("**/api/proctor/points/led1/verification", (route) =>
    route.fulfill({
      status: 409,
      contentType: "application/json",
      body: JSON.stringify({
        success: false,
        message: "Ledger entry has already been verified or rejected",
      }),
    })
  );

  await page.goto("/proctor/students/student1");
  const pendingRow = page.locator("article").filter({ hasText: DETAIL.ledger[0].eventId.title });
  await pendingRow.getByRole("button", { name: "Verify" }).click();

  await expect(
    page
      .getByRole("status")
      .filter({ hasText: "This entry was already handled. The latest row has been reloaded." })
  ).toBeVisible();
  await expect(page.getByText("Pending Proctor Verification").first()).toBeVisible();
});

test("proctor cannot open student or admin pages", async ({ page }) => {
  await installApiMocks(page, { user: USERS.proctor });
  await seedSession(page, { user: USERS.proctor });

  await page.goto("/student");
  await expect(page).toHaveURL(/\/proctor$/);

  await page.goto("/admin");
  await expect(page).toHaveURL(/\/proctor$/);
});
