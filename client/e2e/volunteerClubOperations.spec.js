import { test, expect } from "@playwright/test";
import { USERS, installApiMocks, seedSession } from "./support/mockApi.js";

const VOLUNTEER_OPTION = { optionKey: "EVENT_VOLUNTEER", name: "Event Volunteer", points: 10 };

function endedEvent() {
  const startTime = new Date(Date.now() - 4 * 60 * 60 * 1000).toISOString();
  const endTime = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
  return {
    _id: "ev-volunteers",
    title: "Volunteer Operations Workshop",
    description: "Hands-on campus event.",
    category: "Workshop",
    venueId: { _id: "v1", name: "Auditorium 1", capacity: 100 },
    startTime,
    endTime,
    registrationDeadline: startTime,
    seatLimit: 60,
    registeredCount: 2,
    status: "approved",
    archived: false,
    pointsStatus: "none",
    activityCategorySnapshot: {
      categoryId: "cat1",
      categoryCode: "TECH-WK",
      categoryName: "Technical Workshop",
      groupName: "Technical Skills",
      defaultOptionKey: "participant",
      options: [
        { optionKey: "participant", name: "Participant", points: 10 },
        VOLUNTEER_OPTION,
      ],
    },
    volunteerRecruitment: {
      enabled: true,
      required: 3,
      roles: ["Setup", "Registration desk"],
      deadline: startTime,
    },
  };
}

function volunteerApplication(id, name, status, extra = {}) {
  return {
    _id: id,
    eventId: "ev-volunteers",
    userId: {
      _id: `student-${id}`,
      name,
      rollNo: `1BM23CS${id.slice(-3)}`,
      branch: "CSE",
      year: 3,
    },
    role: "Setup",
    status,
    attendanceStatus: "unmarked",
    hoursWorked: null,
    pointsLedgerId: null,
    pointsVerificationStatus: "not_proposed",
    ...extra,
  };
}

async function openVolunteerEvent(page, applications = [], options = {}) {
  const event = endedEvent();
  const state = await installApiMocks(page, {
    user: USERS.clubLead,
    clubEvents: [event],
    clubAttendanceByEvent: { [event._id]: [] },
    clubRosterByEvent: { [event._id]: [] },
    clubVolunteerApplicationsByEvent: { [event._id]: applications },
    ...options,
  });
  await seedSession(page, { user: USERS.clubLead, theme: "light" });
  await page.goto(`/club/events/${event._id}`);
  await expect(page.getByRole("heading", { name: event.title })).toBeVisible();
  await expect(page.getByTestId("volunteer-operations")).toBeVisible();
  return state;
}

test("club lead reviews applicants, records hours, and proposes volunteer points", async ({ page }) => {
  const applications = [
    volunteerApplication("vol-app-approve", "Asha Rao", "pending"),
    volunteerApplication("vol-app-reject", "Nikhil Das", "pending"),
    volunteerApplication("vol-app-attend", "Sara Iyer", "approved"),
  ];
  const state = await openVolunteerEvent(page, applications);

  const approvedRow = page.getByTestId("volunteer-row-vol-app-approve");
  await approvedRow.getByRole("button", { name: "Approve" }).click();
  await expect(approvedRow.getByText("Approved", { exact: true })).toBeVisible();

  const rejectedRow = page.getByTestId("volunteer-row-vol-app-reject");
  await rejectedRow.getByRole("button", { name: "Reject" }).click();
  await expect(rejectedRow.getByText("Rejected", { exact: true })).toBeVisible();

  const attendanceRow = page.getByTestId("volunteer-row-vol-app-attend");
  await attendanceRow.getByLabel("Attendance").selectOption("attended");
  await attendanceRow.getByLabel("Hours worked").fill("3.5");
  await attendanceRow.getByRole("button", { name: "Save attendance" }).click();
  await expect(attendanceRow.getByText("Attended", { exact: true })).toBeVisible();
  await expect(attendanceRow.getByText("Hours recorded: 3.5")).toBeVisible();

  await attendanceRow.getByRole("button", { name: "Propose points" }).click();
  await expect(attendanceRow.getByText("Pending Proctor", { exact: true })).toBeVisible();
  await expect(state.clubRequests.some((entry) => entry === "GET /api/events/ev-volunteers/volunteer-applications")).toBe(true);

  const attendeeSection = page.getByRole("heading", { name: "Attendees & Certificates" }).locator("xpath=../../..");
  await expect(attendeeSection).not.toContainText("Asha Rao");
  await expect(attendeeSection).not.toContainText("Sara Iyer");

  for (const width of [360, 600, 768, 1024, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    const overflows = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(overflows, `volunteer operations overflow at ${width}px`).toBe(false);
  }
});

test("club lead sees friendly server errors when a volunteer approval is no longer available", async ({ page }) => {
  const application = volunteerApplication("vol-app-full", "Mira Joshi", "pending");
  const row = page.getByTestId("volunteer-row-vol-app-full");
  await openVolunteerEvent(page, [application], {
    volunteerOperationErrors: {
      approve: { code: "VOLUNTEER_SLOTS_FULL_OR_CLOSED", message: "No volunteer slots are available", status: 409 },
    },
  });
  await row.getByRole("button", { name: "Approve" }).click();
  await expect(page.getByRole("alert")).toContainText("There are no volunteer slots available");
  await expect(row.getByText("Pending review", { exact: true })).toBeVisible();
});

test("event form disables recruitment when the selected activity category has no volunteer option", async ({ page }) => {
  const state = await installApiMocks(page, {
    user: USERS.clubLead,
    clubCategories: [{
      _id: "cat-no-volunteer",
      code: "GENERAL",
      name: "General Activity",
      options: [{ optionKey: "participant", name: "Participant", points: 5 }],
    }],
  });
  await seedSession(page, { user: USERS.clubLead, theme: "light" });
  await page.goto("/club");
  await page.getByRole("button", { name: /Create Event/i }).click();

  const modal = page.getByRole("dialog");
  await modal.locator("#ev-act-cat").selectOption("cat-no-volunteer");
  await expect(modal.locator("#ev-volunteer-enabled")).toBeDisabled();
  await expect(modal.getByText(/choose an activity category with an EVENT_VOLUNTEER option/i)).toBeVisible();
  expect(state.lastCreated).toBeNull();
});

test("event form sends the accepted recruitment fields when recruitment is enabled", async ({ page }) => {
  const state = await installApiMocks(page, { user: USERS.clubLead });
  await seedSession(page, { user: USERS.clubLead, theme: "light" });
  await page.goto("/club");
  await page.getByRole("button", { name: /Create Event/i }).click();

  const modal = page.getByRole("dialog");
  await modal.locator("#ev-title").fill("Volunteer onboarding session");
  await modal.locator("#ev-venue").selectOption("v1");
  await modal.locator("#ev-act-cat").selectOption("cat1");
  await modal.locator("#ev-volunteer-enabled").check();
  await modal.locator("#ev-volunteer-required").fill("4");
  await modal.locator("#ev-volunteer-roles").fill("Setup, Registration desk");
  const eventDate = await modal.locator("#ev-start-date").inputValue();
  await modal.getByLabel("Volunteer application deadline date (IST)").fill(eventDate);
  await modal.getByLabel("Volunteer application deadline time (IST)").fill("09:30");
  await modal.getByRole("button", { name: "Submit Proposal" }).click();

  await expect(modal).toHaveCount(0);
  expect(state.lastCreated.volunteerRecruitment).toMatchObject({
    enabled: true,
    required: 4,
    roles: ["Setup", "Registration desk"],
    deadline: `${eventDate}T09:30:00.000+05:30`,
  });
});
