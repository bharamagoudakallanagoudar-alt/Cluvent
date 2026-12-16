import { test, expect } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { USERS, installApiMocks, seedSession } from "./support/mockApi.js";

const OUT_DIR = "docs/screenshots/t19b1";

function getCurrentIstMonthPrefix() {
  const ist = new Date(Date.now() + 330 * 60 * 1000);
  const y = ist.getUTCFullYear();
  const m = String(ist.getUTCMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

function getFutureIstDate(daysAhead = 2) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return new Date(Date.UTC(Number(values.year), Number(values.month) - 1, Number(values.day) + daysAhead))
    .toISOString()
    .slice(0, 10);
}

function buildSampleFixtures() {
  const monthPrefix = getCurrentIstMonthPrefix();
  const clashDate = getFutureIstDate();
  const futureStart = `${monthPrefix}-20T10:00:00.000+05:30`;
  const futureEnd = `${monthPrefix}-20T12:00:00.000+05:30`;
  const clashStart = `${clashDate}T14:00:00.000+05:30`;
  const clashEnd = `${clashDate}T16:00:00.000+05:30`;
  const endedStart = new Date(Date.now() - 4 * 60 * 60 * 1000).toISOString();
  const endedEnd = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();

  const categorySnapshot = {
    categoryId: "cat1",
    categoryCode: "TECH-WK",
    categoryName: "Technical Workshop",
    groupName: "Technical Skills",
    defaultOptionKey: "participant",
    options: [
      { optionKey: "participant", name: "Participant", points: 10 },
      { optionKey: "organizer", name: "Core Organizer", points: 20 },
    ],
  };

  const clubEvents = [
    {
      _id: "ev-approved",
      title: "Cloud Architecture Bootcamp",
      description: "Hands-on cloud systems workshop.",
      category: "Workshop",
      venueId: { _id: "v1", name: "Auditorium 1", capacity: 350 },
      startTime: futureStart,
      endTime: futureEnd,
      registrationDeadline: `${monthPrefix}-19T18:00:00.000+05:30`,
      seatLimit: 120,
      registeredCount: 48,
      status: "approved",
      archived: false,
      skillsTagged: ["Cloud", "Docker"],
      pointsStatus: "none",
      activityCategorySnapshot: categorySnapshot,
    },
    {
      _id: "ev-ended",
      title: "Systems Hackathon Finals",
      description: "Final pitching and evaluation.",
      category: "Hackathon",
      venueId: { _id: "v2", name: "Seminar Hall B", capacity: 120 },
      startTime: endedStart,
      endTime: endedEnd,
      registrationDeadline: endedStart,
      seatLimit: 60,
      registeredCount: 2,
      status: "approved",
      archived: false,
      skillsTagged: ["Systems"],
      pointsStatus: "none",
      activityCategorySnapshot: categorySnapshot,
    },
    {
      _id: "ev-pending",
      title: "Intro to Rust Study Jam",
      description: "Peer-led Rust ownership session.",
      category: "Technical",
      venueId: { _id: "v2", name: "Seminar Hall B", capacity: 120 },
      startTime: `${monthPrefix}-22T15:00:00.000+05:30`,
      endTime: `${monthPrefix}-22T17:00:00.000+05:30`,
      registrationDeadline: `${monthPrefix}-21T18:00:00.000+05:30`,
      seatLimit: 80,
      registeredCount: 0,
      status: "pending",
      archived: false,
      skillsTagged: ["Rust"],
      pointsStatus: "none",
      activityCategorySnapshot: categorySnapshot,
    },
    {
      _id: "ev-rejected",
      title: "Midnight Gaming LAN",
      description: "Late night tournament.",
      category: "Social",
      venueId: { _id: "v1", name: "Auditorium 1", capacity: 350 },
      startTime: `${monthPrefix}-24T21:00:00.000+05:30`,
      endTime: `${monthPrefix}-24T23:00:00.000+05:30`,
      registrationDeadline: `${monthPrefix}-24T17:00:00.000+05:30`,
      seatLimit: 100,
      registeredCount: 0,
      status: "rejected",
      rejectionReason: "Campus auditorium closes by 8:30 PM IST.",
      archived: false,
      skillsTagged: [],
      pointsStatus: "none",
      activityCategorySnapshot: null,
    },
  ];

  // Own booking + privacy-masked foreign booking (no title/club fields)
  const clubBookings = [
    {
      id: "ev-approved",
      title: "Cloud Architecture Bootcamp",
      status: "approved",
      venueId: "v1",
      venueName: "Auditorium 1",
      startTime: futureStart,
      endTime: futureEnd,
      isOwnClub: true,
    },
    {
      venueId: "v1",
      venueName: "Auditorium 1",
      startTime: clashStart,
      endTime: clashEnd,
      isOwnClub: false,
    },
  ];

  const clubAttendanceByEvent = {
    "ev-ended": [
      {
        registrationId: "reg1",
        qrToken: "FULL-QR-TOKEN-9012",
        status: "registered",
        attended: true,
        attendedAt: endedEnd,
        checkedInBy: "lead1",
        user: {
          _id: "s1",
          name: "Ananya Sharma",
          rollNo: "1BM23CS001",
          branch: "CSE",
          year: 3,
        },
      },
      {
        registrationId: "reg2",
        qrToken: "FULL-QR-TOKEN-3456",
        status: "registered",
        attended: false,
        attendedAt: null,
        checkedInBy: null,
        user: {
          _id: "s2",
          name: "Nikhil Rao",
          rollNo: "1BM23CS002",
          branch: "CSE",
          year: 3,
        },
      },
    ],
    "ev-approved": [
      {
        registrationId: "reg-door-1",
        qrToken: "FULL-QR-TOKEN-9012",
        status: "registered",
        attended: false,
        attendedAt: null,
        checkedInBy: null,
        user: {
          _id: "s1",
          name: "Ananya Sharma",
          rollNo: "1BM23CS001",
          branch: "CSE",
          year: 3,
        },
      },
    ],
  };

  const clubRosterByEvent = {
    "ev-ended": [
      {
        registrationId: "reg1",
        userId: "s1",
        name: "Ananya Sharma",
        rollNo: "1BM23CS001",
        branch: "CSE",
        year: 3,
        isLateralEntry: false,
        attended: true,
        role: "participant",
      },
    ],
  };

  return {
    monthPrefix,
    clashDate,
    clubEvents,
    clubBookings,
    clubAttendanceByEvent,
    clubRosterByEvent,
  };
}

test.describe("T19b-1 Club Lead Workspace", () => {
  test("unassigned club lead sees clean guard state", async ({ page }) => {
    await installApiMocks(page, { user: USERS.unassignedClubLead });
    await seedSession(page, { user: USERS.unassignedClubLead, theme: "light" });

    await page.goto("/club");
    await expect(page.getByText("No club assigned to your account yet")).toBeVisible();
    await expect(page.getByRole("button", { name: /Create Event/i })).toBeDisabled();
  });

  test("dashboard KPIs, URL filters, rejection reason, empty-page clamp on cancel, and venue calendar privacy", async ({
    page,
  }) => {
    const fx = buildSampleFixtures();
    // Add 10 more pending events (10 + 1 from fx = 11 pending) -> page 2 has 1 pending event
    const extraEvents = Array.from({ length: 10 }, (_, idx) => ({
      _id: `ev-extra-${idx + 1}`,
      title: `Extra Session ${idx + 1}`,
      description: "Extra workshop",
      category: "Workshop",
      venueId: { _id: "v2", name: "Seminar Hall B", capacity: 120 },
      startTime: `${fx.monthPrefix}-26T10:00:00.000+05:30`,
      endTime: `${fx.monthPrefix}-26T12:00:00.000+05:30`,
      registrationDeadline: `${fx.monthPrefix}-25T18:00:00.000+05:30`,
      seatLimit: 40,
      registeredCount: 3,
      status: "pending",
      archived: false,
      skillsTagged: [],
      pointsStatus: "none",
      activityCategorySnapshot: null,
    }));

    const state = await installApiMocks(page, {
      user: USERS.clubLead,
      clubEvents: [...fx.clubEvents, ...extraEvents],
      clubBookings: fx.clubBookings,
      bookingsTruncated: true,
    });
    await seedSession(page, { user: USERS.clubLead, theme: "light" });

    await page.goto("/club");
    await expect(page.getByRole("heading", { name: "ACM BMSCE" })).toBeVisible();
    await expect(page.getByText("Campus auditorium closes by 8:30 PM IST.").first()).toBeVisible();

    // Verify GET /api/events explicitly scopes to own club=club1
    expect(state.clubRequests.some((r) => r.includes("/api/events?club=club1"))).toBe(true);

    // Venue-clash calendar privacy + truncated banner + venue filter isolation
    await expect(page.getByText(/Showing the first 200 venue bookings/i)).toBeVisible();
    const clashDateButton = page.getByRole("button", { name: new RegExp(fx.clashDate) });
    await expect(clashDateButton).toContainText("Booked");
    await clashDateButton.click();
    await expect(page.getByRole("heading", { name: fx.clashDate })).toBeVisible();

    // Filter calendar to Seminar Hall B (v2): the Auditorium 1 booking must disappear on the clash date.
    await page.locator("#venue-calendar-filter").selectOption("v2");
    await expect(clashDateButton).not.toContainText("Booked");

    // URL-synced status filter
    await page.getByRole("button", { name: "Rejected" }).click();
    await expect(page).toHaveURL(/status=rejected/);
    await expect(page.getByText("Midnight Gaming LAN").first()).toBeVisible();

    // Switch to Pending (11 items -> 2 pages), go to Page 2 (1 item), cancel it -> clamps to Page 1
    await page.getByRole("button", { name: "Pending" }).click();
    await expect(page).toHaveURL(/status=pending/);
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await expect(page).toHaveURL(/page=2/);

    await page.getByRole("button", { name: /^Cancel$/i }).first().click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("active-registration quota slots");
    await expect(dialog).toContainText("Does not send automated email or push notifications");
    await dialog.getByRole("button", { name: "Confirm Cancel Event" }).click();
    await expect(page).toHaveURL(/\/club\?status=pending$/);
  });

  test("create event live clash + 409 error, and approved event locked fields", async ({ page }) => {
    const fx = buildSampleFixtures();
    let forceSaveConflict = true;

    await installApiMocks(page, {
      user: USERS.clubLead,
      clubEvents: fx.clubEvents,
      clubBookings: fx.clubBookings,
      onClubRequest: async ({ route, path, method, json }) => {
        if (path === "/api/events" && method === "POST" && forceSaveConflict) {
          forceSaveConflict = false;
          return json(
            route,
            { success: false, message: "Auditorium 1 is already booked during that window." },
            409
          );
        }
        return null;
      },
    });
    await seedSession(page, { user: USERS.clubLead, theme: "dark" });

    await page.goto("/club");
    await page.getByRole("button", { name: /Create Event/i }).click();

    const modal = page.getByRole("dialog");
    await modal.locator("#ev-title").fill("AI Systems Colloquium");
    await modal.locator("#ev-desc").fill("Deep dive into inference systems.");
    await modal.locator("#ev-venue").selectOption("v1");
    await modal.locator("#ev-start-date").fill(fx.clashDate);
    await modal.locator("#ev-start-time").fill("14:30");
    await modal.locator("#ev-end-date").fill(fx.clashDate);
    await modal.locator("#ev-end-time").fill("15:30");
    await modal.locator("#ev-deadline-date").fill(fx.clashDate);
    await modal.locator("#ev-deadline-time").fill("12:00");

    // Live clash banner from check-conflict / bookings
    await expect(modal.getByTestId("live-clash-warning")).toBeVisible();

    // First submit triggers mocked 409 error inline
    await modal.getByRole("button", { name: "Submit Proposal" }).click();
    await expect(modal.getByText("Auditorium 1 is already booked during that window.")).toBeVisible();

    // Move to non-clashing slot and submit -> succeeds
    await modal.locator("#ev-start-date").fill(`${fx.monthPrefix}-28`);
    await modal.locator("#ev-end-date").fill(`${fx.monthPrefix}-28`);
    await modal.locator("#ev-deadline-date").fill(`${fx.monthPrefix}-27`);
    await modal.getByRole("button", { name: "Submit Proposal" }).click();
    await expect(modal).toHaveCount(0);
    await expect(page.getByText("AI Systems Colloquium").first()).toBeVisible();

    // Open Edit on Approved event -> verify venue, start/end, deadline, activity category are locked
    const approvedRow = page.locator("tr", { hasText: "Cloud Architecture Bootcamp" });
    await approvedRow.getByRole("button", { name: /Edit/i }).click();
    const editModal = page.getByRole("dialog");
    await expect(editModal.locator("#ev-venue")).toBeDisabled();
    await expect(editModal.locator("#ev-start-date")).toBeDisabled();
    await expect(editModal.locator("#ev-end-date")).toBeDisabled();
    await expect(editModal.locator("#ev-deadline-date")).toBeDisabled();
    await expect(editModal.locator("#ev-act-cat")).toBeDisabled();
    await expect(editModal.locator("#ev-title")).toBeEnabled();
    await editModal.getByRole("button", { name: "Cancel" }).click();
  });

  test("event detail: certificate issuance, points roster unsaved guard, confirm + 409 handling", async ({
    page,
  }) => {
    const fx = buildSampleFixtures();
    let triggerConfirm409Once = true;

    await installApiMocks(page, {
      user: USERS.clubLead,
      clubEvents: fx.clubEvents,
      clubBookings: fx.clubBookings,
      clubAttendanceByEvent: fx.clubAttendanceByEvent,
      clubRosterByEvent: fx.clubRosterByEvent,
      onClubRequest: async ({ route, path, method, json }) => {
        if (path === "/api/events/ev-ended/points/confirm" && method === "POST" && triggerConfirm409Once) {
          triggerConfirm409Once = false;
          return json(
            route,
            { success: false, message: "Points crediting is currently in progress." },
            409
          );
        }
        return null;
      },
    });
    await seedSession(page, { user: USERS.clubLead, theme: "light" });

    await page.goto("/club/events/ev-ended");
    await expect(page.getByRole("heading", { name: "Systems Hackathon Finals" })).toBeVisible();
    // Privacy: student emails never exposed
    await expect(page.locator("body")).not.toContainText("@bmsce.ac.in");

    // Issue certificate
    await page.getByRole("button", { name: "Issue Certificate" }).first().click();
    await expect(page.getByText(/Verification ID: CLV-REG1-2026/)).toBeVisible();

    // Edit role -> unsaved guard disables Submit button
    await page.locator("#role-reg1").selectOption("organizer");
    const submitBtn = page.getByRole("button", { name: "Submit points for Proctor verification" });
    await expect(submitBtn).toBeDisabled();
    await expect(page.getByText(/Save or discard roster role changes before submitting/i)).toBeVisible();

    // Save roster roles -> Submit button unlocks
    await page.getByRole("button", { name: "Save Roster Roles" }).click();
    await expect(page.getByText("Points roster saved.")).toBeVisible();
    await expect(submitBtn).toBeEnabled();

    // First submit returns 409 error cleanly
    await submitBtn.click();
    let confirmModal = page.getByRole("dialog");
    await confirmModal.getByRole("button", { name: "Confirm Submit Points" }).click();
    await expect(page.getByText("Points crediting is currently in progress.")).toBeVisible();

    // Second submit -> succeeds & locks roster
    await submitBtn.click();
    confirmModal = page.getByRole("dialog");
    await confirmModal.getByRole("button", { name: "Confirm Submit Points" }).click();
    await expect(page.getByText("Submitted for Proctor verification", { exact: true })).toBeVisible();
    await expect(page.locator("#role-reg1")).toBeDisabled();
    await expect(submitBtn).toBeDisabled();
  });

  test("door scan: processing lock, last-4 token masking, duplicate 409 & invalid 404", async ({
    page,
  }) => {
    const fx = buildSampleFixtures();
    await installApiMocks(page, {
      user: USERS.clubLead,
      clubEvents: fx.clubEvents,
      clubBookings: fx.clubBookings,
      clubAttendanceByEvent: fx.clubAttendanceByEvent,
      onClubRequest: async ({ path, method }) => {
        if (path === "/api/attendance/scan" && method === "POST") {
          await new Promise((r) => setTimeout(r, 250));
        }
        return null;
      },
    });
    await seedSession(page, { user: USERS.clubLead, theme: "dark" });

    await page.goto("/club/events/ev-approved/scan");
    const input = page.locator("#door-scan-token");
    await input.fill("FULL-QR-TOKEN-9012");
    await page.getByRole("button", { name: "Verify & Check In" }).click();

    // Core Rule 9: immediate "Processing..." lock and cleared input
    await expect(page.getByText(/Processing\.\.\. Scanner paused/i)).toBeVisible();
    await expect(input).toHaveValue("");

    // Scan succeeds, only last 4 chars (••••9012) rendered, full token nowhere in DOM or localStorage
    await expect(page.getByText("Checked in").first()).toBeVisible();
    await expect(page.getByText("••••9012").first()).toBeVisible();
    const bodyText = await page.evaluate(() => document.body.innerText);
    expect(bodyText).not.toContain("FULL-QR-TOKEN-9012");
    const lsDump = await page.evaluate(() => JSON.stringify(localStorage));
    expect(lsDump).not.toContain("FULL-QR-TOKEN-9012");
    expect(page.url()).not.toContain("FULL-QR-TOKEN-9012");

    // Duplicate scan -> 409 Already checked in
    await input.fill("FULL-QR-TOKEN-9012");
    await page.getByRole("button", { name: "Verify & Check In" }).click();
    await expect(page.getByText("Already checked in").first()).toBeVisible();

    // Unknown token -> 404 Not registered / Invalid QR
    await input.fill("UNKNOWN-TOKEN-7788");
    await page.getByRole("button", { name: "Verify & Check In" }).click();
    await expect(page.getByText("Not registered / Invalid QR").first()).toBeVisible();
    await expect(page.getByText("••••7788").first()).toBeVisible();
  });

  test("role guards block student, proctor, and admin from /club routes", async ({ page }) => {
    for (const user of [USERS.student, USERS.proctor, USERS.admin]) {
      await installApiMocks(page, { user });
      await seedSession(page, { user, theme: "light" });
      for (const route of ["/club", "/club/events/ev-1", "/club/events/ev-1/scan"]) {
        await page.goto(route);
        await expect(page).not.toHaveURL(/\/club($|\/)/);
      }
    }
  });

  test("capture T19b-1 screenshots (dark/light, desktop 1440x900 & mobile 390x844) without overflow", async ({
    browser,
  }) => {
    mkdirSync(OUT_DIR, { recursive: true });
    const fx = buildSampleFixtures();

    for (const theme of ["light", "dark"]) {
      // Desktop 1440x900
      const dCtx = await browser.newContext({
        viewport: { width: 1440, height: 900 },
        colorScheme: theme,
      });
      const dPage = await dCtx.newPage();
      await installApiMocks(dPage, {
        user: USERS.clubLead,
        clubEvents: fx.clubEvents,
        clubBookings: fx.clubBookings,
        clubAttendanceByEvent: fx.clubAttendanceByEvent,
        clubRosterByEvent: fx.clubRosterByEvent,
      });
      await seedSession(dPage, { user: USERS.clubLead, theme });

      await dPage.goto("/club");
      await expect(dPage.getByRole("heading", { name: "ACM BMSCE" })).toBeVisible();
      await expect(dPage.locator("button", { hasText: "Booked" }).first()).toBeVisible();
      await dPage.screenshot({ path: `${OUT_DIR}/dashboard_${theme}.png`, fullPage: true });

      // Event modal + clash warning
      await dPage.getByRole("button", { name: /Create Event/i }).click();
      const modal = dPage.getByRole("dialog");
      await modal.locator("#ev-venue").selectOption("v1");
      await modal.locator("#ev-start-date").fill(fx.clashDate);
      await modal.locator("#ev-start-time").fill("14:30");
      await modal.locator("#ev-end-date").fill(fx.clashDate);
      await modal.locator("#ev-end-time").fill("15:30");
      await expect(modal.getByTestId("live-clash-warning")).toBeVisible();
      await dPage.screenshot({ path: `${OUT_DIR}/event_modal_${theme}.png` });
      await modal.getByRole("button", { name: "Cancel" }).click();

      // Event Detail
      await dPage.goto("/club/events/ev-ended");
      await expect(dPage.getByRole("heading", { name: "Systems Hackathon Finals" })).toBeVisible();
      await dPage.screenshot({ path: `${OUT_DIR}/event_detail_${theme}.png`, fullPage: true });

      // Door Scan
      await dPage.goto("/club/events/ev-approved/scan");
      await expect(dPage.getByRole("heading", { name: "Cloud Architecture Bootcamp" })).toBeVisible();
      await dPage.screenshot({ path: `${OUT_DIR}/door_scan_${theme}.png`, fullPage: true });

      await dCtx.close();
    }

    // Mobile 390x844 checks & screenshots (dark & light)
    for (const theme of ["light", "dark"]) {
      const mCtx = await browser.newContext({
        viewport: { width: 390, height: 844 },
        colorScheme: theme,
      });
      const mPage = await mCtx.newPage();
      await installApiMocks(mPage, {
        user: USERS.clubLead,
        clubEvents: fx.clubEvents,
        clubBookings: fx.clubBookings,
        clubAttendanceByEvent: fx.clubAttendanceByEvent,
        clubRosterByEvent: fx.clubRosterByEvent,
      });
      await seedSession(mPage, { user: USERS.clubLead, theme });

      for (const [route, shotName] of [
        ["/club", `dashboard_mobile_${theme}.png`],
        ["/club/events/ev-ended", `event_detail_mobile_${theme}.png`],
        ["/club/events/ev-approved/scan", `door_scan_mobile_${theme}.png`],
      ]) {
        await mPage.goto(route);
        await mPage.waitForLoadState("networkidle");
        const overflow = await mPage.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth
        );
        expect(overflow).toBe(false);
        await mPage.screenshot({ path: `${OUT_DIR}/${shotName}`, fullPage: true });
      }

      await mCtx.close();
    }
  });
});
