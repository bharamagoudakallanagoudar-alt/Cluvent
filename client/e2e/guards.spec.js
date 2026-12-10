import { test, expect } from "@playwright/test";
import { USERS, installApiMocks, seedSession } from "./support/mockApi.js";

test("unauthenticated proctor route redirects to the student login door", async ({ page }) => {
  await installApiMocks(page, { user: null });
  await seedSession(page, { user: null });

  await page.goto("/proctor");
  await expect(page).toHaveURL(/\/login$/);
});

test("student is blocked from the proctor dashboard", async ({ page }) => {
  await installApiMocks(page, { user: USERS.student });
  await seedSession(page, { user: USERS.student });

  await page.goto("/proctor");
  await expect(page).toHaveURL(/\/student$/);
  await expect(page.getByRole("heading", { name: "Ananya Sharma" })).toBeVisible();
});

test("student is blocked from the admin proctors page", async ({ page }) => {
  await installApiMocks(page, { user: USERS.student });
  await seedSession(page, { user: USERS.student });

  await page.goto("/admin/proctors");
  await expect(page).toHaveURL(/\/student(?:\?.*)?$/);
});
