import { test, expect } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { USERS, installApiMocks, seedSession } from "./support/mockApi.js";

const OUT_DIR = "docs/screenshots/uipolish2";

function getCurrentIstMonthPrefix() {
  const ist = new Date(Date.now() + 330 * 60 * 1000);
  const y = ist.getUTCFullYear();
  const m = String(ist.getUTCMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

async function installClubMocks(page) {
  const monthPrefix = getCurrentIstMonthPrefix();
  const clubEvents = [
    {
      _id: "club-ev-1",
      title: "Systems Design Seminar",
      category: "Technical",
      venueId: { _id: "v1", name: "Auditorium 1", capacity: 350 },
      startTime: `${monthPrefix}-20T10:00:00.000+05:30`,
      endTime: `${monthPrefix}-20T12:00:00.000+05:30`,
      seatLimit: 120,
      registeredCount: 48,
      status: "approved",
      archived: false,
    },
  ];
  await installApiMocks(page, { user: USERS.clubLead });
  await page.route("**/api/club/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/club/summary") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: {
            club: { id: "club1", name: "ACM BMSCE" },
            counts: { pending: 2, approved: 5, rejected: 1, cancelled: 0 },
            upcomingRegistrations: 48,
            attendanceRate: 86,
          },
        }),
      });
    }
    if (path === "/api/club/events") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: { events: clubEvents, pagination: { total: 1, page: 1, limit: 10, pages: 1 } },
        }),
      });
    }
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ success: true, data: {} }) });
  });
  await page.route("**/api/venues**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        data: { venues: [{ _id: "v1", name: "Auditorium 1", capacity: 350, active: true }], events: [] },
      }),
    })
  );
  await page.route("**/api/activity-categories**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ success: true, data: { categories: [] } }),
    })
  );
}

async function installAdminMocks(page) {
  const monthPrefix = getCurrentIstMonthPrefix();
  const pendingEvent = {
    _id: "adm-ev-1",
    title: "Distributed Systems Symposium",
    category: "Technical",
    clubId: { _id: "c1", name: "ACM BMSCE" },
    venueId: { _id: "v1", name: "Auditorium 1", capacity: 350 },
    startTime: `${monthPrefix}-21T10:00:00.000+05:30`,
    endTime: `${monthPrefix}-21T12:00:00.000+05:30`,
    seatLimit: 180,
    registeredCount: 0,
    status: "pending",
    venueConflict: { conflict: false, conflictingEvent: null },
  };
  await installApiMocks(page, { user: USERS.admin });
  await page.route("**/api/admin/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/admin/summary") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: {
            pendingEvents: 1,
            pendingClubLeads: 1,
            approvedThisMonth: 4,
            upcomingEvents: 7,
            venuesInUse: 3,
            activeVenuesTotal: 5,
          },
        }),
      });
    }
    if (path === "/api/admin/pending") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: { events: [pendingEvent], pagination: { total: 1, page: 1, limit: 10, pages: 1 } },
        }),
      });
    }
    if (path === "/api/admin/club-leads/pending") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data: { leads: [] } }),
      });
    }
    if (path === "/api/admin/clubs") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data: { clubs: [] } }),
      });
    }
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ success: true, data: {} }) });
  });
  await page.route("**/api/venues**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        data: { venues: [{ _id: "v1", name: "Auditorium 1", capacity: 350, active: true }], events: [] },
      }),
    })
  );
}

test.describe("UI-POLISH-2 Dashboard Polish & Safety Checks", () => {
  test("route transition leaves no ancestor transform/filter, keeps navbar sticky, keeps modal full viewport, and keeps calendar interactive", async ({
    browser,
  }) => {
    const monthPrefix = getCurrentIstMonthPrefix();
    const futureStart = `${monthPrefix}-25T10:00:00.000+05:30`;
    const futureEnd = `${monthPrefix}-25T12:00:00.000+05:30`;

    const calEvent = {
      id: "cal-ev-1",
      _id: "cal-ev-1",
      title: "BMSCE Systems Talk",
      category: "Technical",
      clubName: "ACM BMSCE",
      venueName: "Auditorium 1",
      startTime: futureStart,
      endTime: futureEnd,
      seatLimit: 100,
      seatsLeft: 40,
    };

    const futureReg = {
      _id: "reg-future-1",
      attended: false,
      status: "registered",
      eventId: calEvent,
    };

    const ctx = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      reducedMotion: "no-preference",
    });
    const page = await ctx.newPage();

    await installApiMocks(page, {
      user: USERS.student,
      registrations: [futureReg],
      calendarEvents: [calEvent],
    });
    await seedSession(page, { user: USERS.student, theme: "light" });

    // Start on "/" and perform SPA navigation to "/student" via header dashboard button
    await page.goto("/");
    await expect(page.getByTitle("Open Dashboard")).toBeVisible();
    await page.getByTitle("Open Dashboard").click();
    await expect(page).toHaveURL(/\/student/);

    const calSection = page.getByTestId("section-calendar");
    await expect(calSection).toBeVisible();

    // 1. Calendar must NOT be wrapped in stagger container
    const hasStaggerAncestor = await calSection.evaluate((el) =>
      Boolean(el.closest(".cv-stagger-item")) || el.classList.contains("cv-stagger-item")
    );
    expect(hasStaggerAncestor).toBe(false);

    // 2. Wait for 200ms opacity transition to settle, verify no transform/filter/will-change on route stage
    await page.waitForTimeout(260);
    const stageStyles = await page.locator(".cv-route-enter").evaluate((el) => {
      const cs = getComputedStyle(el);
      return {
        transform: cs.transform,
        filter: cs.filter,
        willChange: cs.willChange,
      };
    });
    expect(stageStyles.transform).toBe("none");
    expect(stageStyles.filter).toBe("none");
    expect(stageStyles.willChange).toBe("auto");

    // 3. Calendar hover preview works cleanly
    const dayCell = calSection
      .locator('[role="gridcell"]')
      .filter({ hasText: "BMSCE Systems Talk" })
      .first();
    await dayCell.hover();
    await expect(calSection.locator(".calendar-popover-glass")).toBeVisible();

    // 4. Scroll down and verify navbar stays sticky + position:fixed ticket modal still covers viewport
    await page.evaluate(() => window.scrollTo(0, 500));
    const headerTop = await page
      .locator("header")
      .evaluate((el) => Math.round(el.getBoundingClientRect().top));
    expect(headerTop).toBe(0);

    await page.getByRole("button", { name: /Show Check-in Pass & QR/i }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    const modalRect = await dialog.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return {
        left: Math.round(r.left),
        top: Math.round(r.top),
        width: Math.round(r.width),
        height: Math.round(r.height),
        innerWidth: window.innerWidth,
        innerHeight: window.innerHeight,
      };
    });
    expect(modalRect.left).toBe(0);
    expect(modalRect.top).toBe(0);
    expect(modalRect.width).toBe(modalRect.innerWidth);
    expect(modalRect.height).toBe(modalRect.innerHeight);
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);

    // 5. Clicking a calendar day cell navigates to day agenda page
    await page.evaluate(() => window.scrollTo(0, 0));
    await dayCell.click();
    await expect(page).toHaveURL(new RegExp(`/student/calendar/${monthPrefix}-25`));

    await ctx.close();
  });

  test("registration and proctor verification trigger aria-live polite celebration without stealing focus and respect reduced motion", async ({
    browser,
  }) => {
    const monthPrefix = getCurrentIstMonthPrefix();
    const suggestedEvent = {
      id: "sug-ev-1",
      _id: "sug-ev-1",
      title: "AI Security Clinic",
      category: "Technical",
      clubName: "ACM BMSCE",
      venueName: "Seminar Hall A",
      startTime: `${monthPrefix}-26T11:00:00.000+05:30`,
      endTime: `${monthPrefix}-26T13:00:00.000+05:30`,
      capacity: 60,
      seatsLeft: 25,
      skillsTagged: ["Security"],
    };

    // A. Student registration celebration under no-preference
    const ctx = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      reducedMotion: "no-preference",
    });
    const page = await ctx.newPage();
    await installApiMocks(page, {
      user: USERS.student,
      publicEvents: [suggestedEvent],
    });
    await seedSession(page, { user: USERS.student, theme: "light" });
    await page.goto("/student");

    const detailsBtn = page
      .getByTestId("section-suggested-events")
      .getByRole("button", { name: /Details/i });
    await detailsBtn.click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();

    await dialog.getByRole("button", { name: /Register as Participant/i }).click();
    const toast = page.getByTestId("success-celebration");
    await expect(toast).toBeVisible();
    await expect(page.locator('[aria-live="polite"]').first()).toContainText("Seat confirmed!");

    // Focus stays inside modal, never stolen by celebration toast
    const focusInsideDialog = await page.evaluate(() => {
      const dlg = document.querySelector('[role="dialog"]');
      return Boolean(dlg && dlg.contains(document.activeElement));
    });
    expect(focusInsideDialog).toBe(true);
    await page.keyboard.press("Escape");
    await ctx.close();

    // B. Reduced motion skips confetti toast while still announcing politely & showing final KPI immediately
    const reducedCtx = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      reducedMotion: "reduce",
    });
    const reducedPage = await reducedCtx.newPage();
    await installApiMocks(reducedPage, {
      user: USERS.student,
      publicEvents: [suggestedEvent],
    });
    await seedSession(reducedPage, { user: USERS.student, theme: "dark" });
    await reducedPage.goto("/student");

    await expect(reducedPage.getByTestId("section-points-progress")).toContainText("35");
    await reducedPage
      .getByTestId("section-suggested-events")
      .getByRole("button", { name: /Details/i })
      .click();
    await reducedPage
      .getByRole("dialog")
      .getByRole("button", { name: /Register as Participant/i })
      .click();
    await expect(reducedPage.getByTestId("success-celebration")).toHaveCount(0);
    await expect(reducedPage.locator('[aria-live="polite"]').first()).toContainText("Seat confirmed!");
    await reducedCtx.close();

    // C. Proctor points verification celebration & single-shot VerificationBadge animation
    const proctorCtx = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      reducedMotion: "no-preference",
    });
    const proctorPage = await proctorCtx.newPage();
    await installApiMocks(proctorPage, { user: USERS.proctor });
    await seedSession(proctorPage, { user: USERS.proctor, theme: "light" });
    await proctorPage.goto("/proctor/students/student1");

    const badgeIter = await proctorPage
      .locator(".cv-badge-pop-once")
      .first()
      .evaluate((el) => getComputedStyle(el).animationIterationCount);
    expect(badgeIter).toBe("1");

    await proctorPage.getByRole("button", { name: /^Verify$/i }).first().click();
    await expect(proctorPage.getByTestId("success-celebration")).toBeVisible();
    await expect(proctorPage.locator('[aria-live="polite"]').first()).toContainText("Points verified!");
    await proctorCtx.close();
  });

  test("captures desktop and mobile dark/light dashboard screenshots into uipolish2 with zero overflow", async ({
    browser,
  }) => {
    test.setTimeout(120000);
    mkdirSync(OUT_DIR, { recursive: true });

    const targets = [
      { slug: "student_desktop_light", width: 1440, height: 900, theme: "light", role: "student", path: "/student" },
      { slug: "student_desktop_dark", width: 1440, height: 900, theme: "dark", role: "student", path: "/student" },
      { slug: "student_mobile_light", width: 390, height: 844, theme: "light", role: "student", path: "/student" },
      { slug: "student_mobile_dark", width: 390, height: 844, theme: "dark", role: "student", path: "/student" },
      { slug: "proctor_desktop_light", width: 1440, height: 900, theme: "light", role: "proctor", path: "/proctor" },
      { slug: "proctor_desktop_dark", width: 1440, height: 900, theme: "dark", role: "proctor", path: "/proctor" },
      { slug: "club_desktop_light", width: 1440, height: 900, theme: "light", role: "clubLead", path: "/club" },
      { slug: "club_desktop_dark", width: 1440, height: 900, theme: "dark", role: "clubLead", path: "/club" },
      { slug: "admin_desktop_light", width: 1440, height: 900, theme: "light", role: "admin", path: "/admin" },
      { slug: "admin_desktop_dark", width: 1440, height: 900, theme: "dark", role: "admin", path: "/admin" },
    ];

    for (const t of targets) {
      const ctx = await browser.newContext({
        viewport: { width: t.width, height: t.height },
        colorScheme: t.theme,
        reducedMotion: "reduce",
      });
      const page = await ctx.newPage();

      if (t.role === "clubLead") {
        await installClubMocks(page);
        await seedSession(page, { user: USERS.clubLead, theme: t.theme });
      } else if (t.role === "admin") {
        await installAdminMocks(page);
        await seedSession(page, { user: USERS.admin, theme: t.theme });
      } else if (t.role === "proctor") {
        await installApiMocks(page, { user: USERS.proctor });
        await seedSession(page, { user: USERS.proctor, theme: t.theme });
      } else {
        await installApiMocks(page, { user: USERS.student });
        await seedSession(page, { user: USERS.student, theme: t.theme });
      }

      await page.goto(t.path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      expect(overflow).toBe(false);

      await page.screenshot({ path: `${OUT_DIR}/${t.slug}.png`, fullPage: true });
      await ctx.close();
    }
  });
});
