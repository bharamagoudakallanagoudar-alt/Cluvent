import { test, expect } from "@playwright/test";
import {
  PROCTORS,
  USERS,
  installApiMocks,
  seedSession,
} from "./support/mockApi.js";

test("admin sees proctor accounts with assignments and student counts", async ({ page }) => {
  await installApiMocks(page, { user: USERS.admin });
  await seedSession(page, { user: USERS.admin });

  await page.goto("/admin/proctors");
  await expect(page.getByRole("heading", { name: "Proctors" })).toBeVisible();
  await expect(page.getByText("3 total")).toBeVisible();

  for (const proctor of PROCTORS) {
    const card = page.locator("article").filter({ hasText: proctor.name });
    await expect(card).toBeVisible();
    await expect(card).toContainText(`${proctor.studentCount} assigned students`);
  }

  await expect(page.getByText("Suspended").first()).toBeVisible();
});

test("admin gets a clear overlap error when creating a proctor", async ({ page }) => {
  const state = await installApiMocks(page, { user: USERS.admin, overlapOnCreate: true });
  await seedSession(page, { user: USERS.admin });

  await page.goto("/admin/proctors");
  await page.getByRole("button", { name: "Create proctor" }).first().click();

  await page.locator("#proctor-name").fill("Dr. Naveen Kumar");
  await page.locator("#proctor-email").fill("naveen.kumar@bmsce.ac.in");
  await page.getByLabel("Batch (2 digits)").fill("23");
  await page.getByRole("checkbox", { name: "A", exact: true }).check({ force: true });

  await page.locator("form").getByRole("button", { name: "Create proctor", exact: true }).click();

  const alert = page.getByRole("alert");
  await expect(alert).toContainText("Assignment overlap detected");
  await expect(alert).toContainText("Conflict: branch CSE, batch 23, section A.");
  expect(state.lastCreated).toEqual({
    name: "Dr. Naveen Kumar",
    email: "naveen.kumar@bmsce.ac.in",
    assignments: [{ branch: "CSE", batch: "23", sections: ["A"] }],
  });
});

test("admin can set assignments for a proctor", async ({ page }) => {
  const state = await installApiMocks(page, { user: USERS.admin });
  await seedSession(page, { user: USERS.admin });

  await page.goto("/admin/proctors");
  const card = page.locator("article").filter({ hasText: "Dr. Meera Rao" });
  await card.getByRole("button", { name: "Edit assignments" }).click();

  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Edit assignments" })).toBeVisible();
  await dialog.getByRole("checkbox", { name: "C", exact: true }).check({ force: true });
  await dialog.getByRole("button", { name: "Save assignments" }).click();

  await expect(page.getByRole("status").filter({ hasText: "Assignments updated." })).toBeVisible();
  const updated = state.proctors.find((proctor) => proctor.id === "proctor1");
  expect(updated.assignments[0].sections).toEqual(["A", "B", "C"]);
});

test("admin can suspend and reactivate a proctor", async ({ page }) => {
  const state = await installApiMocks(page, { user: USERS.admin });
  await seedSession(page, { user: USERS.admin });

  await page.goto("/admin/proctors");
  const card = page.locator("article").filter({ hasText: "Dr. Meera Rao" });
  await card.getByRole("button", { name: "Suspend" }).click();

  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Suspend proctor" })).toBeVisible();
  await dialog.getByRole("button", { name: "Suspend proctor" }).click();

  await expect(page.getByRole("status").filter({ hasText: "Proctor suspended." })).toBeVisible();
  expect(state.proctors.find((proctor) => proctor.id === "proctor1").accountStatus).toBe(
    "suspended"
  );

  const suspendedCard = page.locator("article").filter({ hasText: "Dr. Meera Rao" });
  await expect(suspendedCard.getByText("Suspended")).toBeVisible();
  await suspendedCard.getByRole("button", { name: "Activate" }).click();
  const activateDialog = page.getByRole("dialog");
  await activateDialog.getByRole("button", { name: "Activate proctor" }).click();

  await expect(page.getByRole("status").filter({ hasText: "Proctor activated." })).toBeVisible();
  expect(state.proctors.find((proctor) => proctor.id === "proctor1").accountStatus).toBe("active");
});
