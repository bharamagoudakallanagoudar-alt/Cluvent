import { test, expect } from "@playwright/test";
import { installApiMocks, seedSession, USERS } from "./support/mockApi.js";

const futureEvent = (recruitment) => ({
  id: "vol-event-1",
  title: "Campus Service Day",
  category: "Social",
  clubName: "NSS Club",
  venueName: "Main Hall",
  startTime: "2027-01-20T04:30:00.000Z",
  endTime: "2027-01-20T08:30:00.000Z",
  capacity: 80,
  seatsLeft: 50,
  volunteerRecruitment: recruitment,
});

test("student applies to volunteer and sees Pending status", async ({ page }) => {
  await installApiMocks(page, { user: USERS.student, publicEvents: [futureEvent({ enabled: true, slotsAvailable: 3, roles: ["Setup", "Check-in"], deadline: "2027-01-19T23:59:00.000Z" })] });
  await seedSession(page, { user: USERS.student });
  await page.goto("/");
  await page.getByTestId("event-month-groups").getByTestId("event-card").getByRole("button", { name: "View details" }).click();
  const card = page.getByTestId("volunteer-application-card");
  await expect(card).toContainText("3 slots left");
  await card.getByRole("button", { name: "Apply to volunteer" }).click();
  await expect(card.getByRole("status")).toHaveText("Pending");
});

test("full recruitment shows Slots full and closed recruitment is hidden", async ({ page }) => {
  await installApiMocks(page, { user: USERS.student, publicEvents: [futureEvent({ enabled: true, slotsAvailable: 0, roles: ["Setup"] })] });
  await seedSession(page, { user: USERS.student });
  await page.goto("/");
  await page.getByTestId("event-month-groups").getByTestId("event-card").getByRole("button", { name: "View details" }).click();
  await expect(page.getByTestId("volunteer-application-card")).toContainText("Slots full");

  await page.goto("/");
  await page.route("**/api/public/events**", async (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ success: true, data: { events: [futureEvent({ enabled: false, slotsAvailable: 0, roles: [], deadline: null })] } }),
  }));
  await page.reload();
  await page.getByTestId("event-month-groups").getByTestId("event-card").getByRole("button", { name: "View details" }).click();
  await expect(page.getByTestId("volunteer-application-card")).toHaveCount(0);
});

test("student points card shows source split and stays within mobile and tablet widths", async ({ page }) => {
  await installApiMocks(page, {
    user: USERS.student,
    volunteerApplications: [{ _id: "va1", eventId: { _id: "ev1", title: "Campus Service Day" }, role: "Setup", status: "approved", hoursWorked: 2, pointsLedgerId: "vl1" }],
    pointsData: {
      pointsTotal: 35, pointsVerified: 20, pointsPendingVerification: 15, degreeTarget: 100,
      sourceTallies: { attendee: { total: 25, verified: 20, pending: 5 }, volunteer: { total: 10, verified: 0, pending: 10 } },
      groupTallies: { collegeEvents: { points: 25, cap: 60 }, ngoVolunteering: { points: 10, cap: 40 } },
      categoryBreakdown: { COLLEGE_FESTS: 20, NSS_AND_CLUBS: 10 },
      ledger: [{ _id: "vl1", volunteerApplicationId: "va1", verification: { status: "pending" } }],
    },
  });
  await seedSession(page, { user: USERS.student });
  await page.goto("/student");
  await expect(page.getByTestId("volunteer-applications-section")).toContainText("Pending verification");
  await expect(page.getByTestId("volunteer-applications-section")).toContainText("2 hours");
  const points = page.getByTestId("section-points-progress");
  await expect(points).toContainText("Volunteer points");
  await expect(points).toContainText("Attendee points");
  for (const width of [360, 600, 768, 1024, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
});
