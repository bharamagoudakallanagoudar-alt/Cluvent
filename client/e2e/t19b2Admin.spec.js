import { test, expect } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { USERS, installApiMocks, seedSession } from "./support/mockApi.js";

const OUT_DIR = "docs/screenshots/t19b2";

function getCurrentIstMonthPrefix() {
  const ist = new Date(Date.now() + 330 * 60 * 1000);
  const y = ist.getUTCFullYear();
  const m = String(ist.getUTCMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

function buildAdminFixtures() {
  const monthPrefix = getCurrentIstMonthPrefix();
  const futureStart1 = `${monthPrefix}-21T10:00:00.000+05:30`;
  const futureEnd1 = `${monthPrefix}-21T12:00:00.000+05:30`;
  const futureStart2 = `${monthPrefix}-23T14:00:00.000+05:30`;
  const futureEnd2 = `${monthPrefix}-23T16:00:00.000+05:30`;
  const approvedStart = `${monthPrefix}-18T11:00:00.000+05:30`;
  const approvedEnd = `${monthPrefix}-18T13:00:00.000+05:30`;
  const maskedStart = `${monthPrefix}-19T15:00:00.000+05:30`;
  const maskedEnd = `${monthPrefix}-19T17:00:00.000+05:30`;

  const adminEvents = [
    {
      _id: "adm-ev-1",
      title: "Distributed Systems Symposium",
      category: "Technical",
      clubId: { _id: "c1", name: "ACM BMSCE" },
      venueId: { _id: "v1", name: "Auditorium 1", capacity: 350 },
      startTime: futureStart1,
      endTime: futureEnd1,
      seatLimit: 180,
      registeredCount: 0,
      status: "pending",
      venueConflict: { conflict: false, conflictingEvent: null },
    },
    {
      _id: "adm-ev-2",
      title: "Overlapping Robo Expo",
      category: "Workshop",
      clubId: { _id: "c3", name: "Robotics Club" },
      venueId: { _id: "v1", name: "Auditorium 1", capacity: 350 },
      startTime: futureStart2,
      endTime: futureEnd2,
      seatLimit: 100,
      registeredCount: 0,
      status: "pending",
      venueConflict: {
        conflict: true,
        conflictingEvent: { startTime: futureStart2, endTime: futureEnd2 },
      },
    },
    {
      _id: "adm-ev-3",
      title: "Kubernetes Security Bootcamp",
      category: "Workshop",
      clubId: { _id: "c2", name: "IEEE Student Branch" },
      venueId: { _id: "v2", name: "Seminar Hall B", capacity: 120 },
      startTime: approvedStart,
      endTime: approvedEnd,
      seatLimit: 90,
      registeredCount: 44,
      status: "approved",
      venueConflict: { conflict: false, conflictingEvent: null },
    },
  ];

  const adminClubs = [
    { id: "c1", name: "ACM BMSCE", description: "Computing", logo: "", leadId: null, leadName: null },
    {
      id: "c2",
      name: "IEEE Student Branch",
      description: "Engineering",
      logo: "",
      leadId: "u-existing",
      leadName: "Siddharth Rao",
    },
    { id: "c3", name: "Robotics Club", description: "Robotics", logo: "", leadId: null, leadName: null },
  ];

  const pendingClubLeads = [
    {
      id: "lead-req-open",
      name: "Kavya Menon",
      email: "kavya.cs23@bmsce.ac.in",
      branch: "CSE",
      year: 3,
      rollNo: "1BM23CS045",
      clubId: "c1", // Still unassigned -> preselected
      createdAt: `${monthPrefix}-01T09:30:00.000+05:30`,
    },
    {
      id: "lead-req-claimed",
      name: "Aditya Joshi",
      email: "aditya.ec23@bmsce.ac.in",
      branch: "ECE",
      year: 3,
      rollNo: "1BM23EC019",
      clubId: "c2", // Already claimed by Siddharth Rao -> warning + must pick another
      createdAt: `${monthPrefix}-01T10:15:00.000+05:30`,
    },
  ];

  // Calendar includes both full admin booking AND a masked booking missing title/clubName
  const clubBookings = [
    {
      id: "adm-ev-3",
      venueId: "v2",
      venueName: "Seminar Hall B",
      startTime: approvedStart,
      endTime: approvedEnd,
      status: "approved",
      isOwnClub: false,
      title: "Kubernetes Security Bootcamp",
      clubName: "IEEE Student Branch",
    },
    {
      venueId: "v1",
      venueName: "Auditorium 1",
      startTime: maskedStart,
      endTime: maskedEnd,
      isOwnClub: false,
    },
  ];

  return { monthPrefix, adminEvents, adminClubs, pendingClubLeads, clubBookings };
}

test.describe("T19b-2-lite Admin Dashboard", () => {
  test("KPIs, Proctor link, event queue tabs, pagination clamp, approve, reject modal validation, and 409 reload", async ({
    page,
  }) => {
    const fx = buildAdminFixtures();
    // Add 9 extra pending events -> 11 pending total -> Page 2 has 1 event for empty-page clamp
    const extraPending = Array.from({ length: 9 }, (_, i) => ({
      _id: `adm-extra-${i + 1}`,
      title: `Extra Pending Event ${i + 1}`,
      category: "Technical",
      clubId: { _id: "c1", name: "ACM BMSCE" },
      venueId: { _id: "v2", name: "Seminar Hall B", capacity: 120 },
      startTime: `${fx.monthPrefix}-25T10:00:00.000+05:30`,
      endTime: `${fx.monthPrefix}-25T12:00:00.000+05:30`,
      seatLimit: 60,
      registeredCount: 0,
      status: "pending",
      venueConflict: { conflict: false, conflictingEvent: null },
    }));

    let trigger409Once = false;
    await installApiMocks(page, {
      user: USERS.admin,
      adminEvents: [...fx.adminEvents, ...extraPending],
      adminClubs: fx.adminClubs,
      pendingClubLeads: fx.pendingClubLeads,
      clubBookings: fx.clubBookings,
      onAdminRequest: async ({ route, path, method, json }) => {
        if (path === "/api/admin/events/adm-ev-1/approve" && method === "POST" && trigger409Once) {
          trigger409Once = false;
          return json(
            route,
            { success: false, message: "Event was already decided by another admin." },
            409
          );
        }
        return null;
      },
    });
    await seedSession(page, { user: USERS.admin, theme: "light" });

    await page.goto("/admin");
    await expect(page.getByRole("heading", { name: "Admin Governance Console" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Manage Proctors" })).toHaveAttribute(
      "href",
      "/admin/proctors"
    );

    const kpiGrid = page.getByTestId("admin-kpi-grid");
    await expect(kpiGrid).toContainText("13"); // 11 pending events + 2 pending leads
    await expect(kpiGrid).toContainText("11 events • 2 leads");
    await expect(kpiGrid).toContainText("1 / 2");

    // Conflict flag badge on adm-ev-2
    await expect(page.getByText("Venue conflict").first()).toBeVisible();

    // Pagination: go to Page 2 (1 item), reject it with reason validation -> clamps to Page 1 (/admin)
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await expect(page).toHaveURL(/page=2/);

    const page2Row = page.locator("tr", { hasText: "Extra Pending Event 9" });
    const rejectBtn = page2Row.getByRole("button", { name: "Reject" });
    await rejectBtn.click();

    // Modal Escape closes cleanly & restores focus
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(rejectBtn).toBeFocused();

    // Open again, submit whitespace -> validation blocks
    await rejectBtn.click();
    const modal = page.getByRole("dialog");
    await modal.getByLabel("Rejection reason").fill("   ");
    await modal.getByRole("button", { name: "Reject Event" }).click();
    await expect(modal.getByText("Rejection reason is required.")).toBeVisible();

    // Submit valid reason -> clamps back from page=2 to page 1
    await modal.getByLabel("Rejection reason").fill("Overlaps with department symposium schedule.");
    await modal.getByRole("button", { name: "Reject Event" }).click();
    await expect(modal).toHaveCount(0);
    await expect(page).not.toHaveURL(/page=2/);

    // Approve with 409 once -> banner shows error, second approve succeeds
    trigger409Once = true;
    const row1 = page.locator("tr", { hasText: "Distributed Systems Symposium" });
    await row1.getByRole("button", { name: "Approve" }).click();
    await expect(page.getByText("Event was already decided by another admin.")).toBeVisible();

    await row1.getByRole("button", { name: "Approve" }).click();
    await expect(page.getByText("Event approved successfully")).toBeVisible();
    await expect(page.locator("tr", { hasText: "Distributed Systems Symposium" })).toHaveCount(0);

    // Filter tabs sync to URL
    await page.getByRole("button", { name: "Approved" }).click();
    await expect(page).toHaveURL(/status=approved/);
    await expect(page.getByText("Distributed Systems Symposium").first()).toBeVisible();

    await page.getByRole("button", { name: "Rejected" }).click();
    await expect(page).toHaveURL(/status=rejected/);
    await expect(
      page.getByRole("table").getByText("Overlaps with department symposium schedule.")
    ).toBeVisible();
  });

  test("club lead approvals: preselection, claimed club warning, confirm dialog, reject modal, and 409 reload", async ({
    page,
  }) => {
    const fx = buildAdminFixtures();
    let triggerLead409Once = true;

    await installApiMocks(page, {
      user: USERS.admin,
      adminEvents: fx.adminEvents,
      adminClubs: fx.adminClubs,
      pendingClubLeads: fx.pendingClubLeads,
      clubBookings: fx.clubBookings,
      onAdminRequest: async ({ route, path, method, json }) => {
        if (
          path === "/api/admin/club-leads/lead-req-open/approve" &&
          method === "POST" &&
          triggerLead409Once
        ) {
          triggerLead409Once = false;
          return json(
            route,
            { success: false, message: "Club is already assigned to another active lead" },
            409
          );
        }
        return null;
      },
    });
    await seedSession(page, { user: USERS.admin, theme: "dark" });

    await page.goto("/admin");

    // Card 1 (Kavya): requested club c1 is unassigned -> preselected
    const card1 = page.getByTestId("pending-lead-lead-req-open");
    await expect(card1.locator("select")).toHaveValue("c1");
    // Already-claimed c2 (IEEE Student Branch) is excluded from selector options
    await expect(card1.locator("select option")).toHaveCount(3); // placeholder + c1 + c3

    // Card 2 (Aditya): requested club c2 is claimed -> warning rendered + value empty + approve disabled
    const card2 = page.getByTestId("pending-lead-lead-req-claimed");
    await expect(card2).toContainText("IEEE Student Branch already has an active lead (Siddharth Rao)");
    await expect(card2.locator("select")).toHaveValue("");
    await expect(card2.getByRole("button", { name: "Approve and assign" })).toBeDisabled();

    // Choose c3 for Aditya, wait -> actually let's approve Kavya on c1 via confirm modal
    await card1.getByRole("button", { name: "Approve and assign" }).click();
    const confirmModal = page.getByRole("dialog");
    await expect(confirmModal).toContainText("Kavya Menon");
    await expect(confirmModal).toContainText("ACM BMSCE");
    await expect(confirmModal).toContainText("Club Lead role permissions");
    await confirmModal.getByRole("button", { name: "Confirm Approve & Assign" }).click();

    // First attempt returns 409 -> banner shows error and refreshes
    await expect(page.getByText("Club is already assigned to another active lead")).toBeVisible();

    // Second attempt succeeds -> Kavya removed from pending list
    await card1.getByRole("button", { name: "Approve and assign" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Confirm Approve & Assign" }).click();
    await expect(page.getByText("Club Lead approved successfully")).toBeVisible();
    await expect(page.getByTestId("pending-lead-lead-req-open")).toHaveCount(0);

    // Reject Aditya with reason
    await card2.getByRole("button", { name: "Reject" }).click();
    const rejModal = page.getByRole("dialog");
    await rejModal.getByLabel("Rejection reason").fill("Incomplete department endorsement.");
    await rejModal.getByRole("button", { name: "Reject Applicant" }).click();
    await expect(page.getByText("Club Lead rejected successfully")).toBeVisible();
    await expect(page.getByTestId("pending-lead-lead-req-claimed")).toHaveCount(0);
  });

  test("admin venue calendar shows full event/club details and falls back to Booked when fields are missing", async ({
    page,
  }) => {
    const fx = buildAdminFixtures();
    await installApiMocks(page, {
      user: USERS.admin,
      adminEvents: fx.adminEvents,
      adminClubs: fx.adminClubs,
      pendingClubLeads: [],
      clubBookings: fx.clubBookings,
    });
    await seedSession(page, { user: USERS.admin, theme: "light" });

    await page.goto("/admin");

    // Day 18: full details (title + clubName + Approved status)
    const day18Btn = page.getByRole("button", { name: new RegExp(`${fx.monthPrefix}-18`) });
    await expect(day18Btn).toContainText("Kubernetes Security Bootcamp");
    await day18Btn.click();

    const cal = page.getByTestId("venue-clash-calendar");
    await expect(cal).toContainText("IEEE Student Branch");
    await expect(cal).toContainText("Kubernetes Security Bootcamp");
    await expect(cal).toContainText("Seminar Hall B");

    // Day 19: masked payload missing title/clubName -> safely falls back to "Booked", never "undefined"
    const day19Btn = page.getByRole("button", { name: new RegExp(`${fx.monthPrefix}-19`) });
    await expect(day19Btn).toContainText("Booked");
    await day19Btn.click();
    await expect(cal).toContainText("Auditorium 1");
    await expect(cal).not.toContainText("undefined");
  });

  test("role guards block student, proctor, and club_lead from /admin", async ({ page }) => {
    for (const user of [USERS.student, USERS.proctor, USERS.clubLead]) {
      await installApiMocks(page, { user });
      await seedSession(page, { user, theme: "light" });
      await page.goto("/admin");
      await expect(page).not.toHaveURL(/\/admin$/);
    }
  });

  test("capture T19b-2 screenshots (dark/light, desktop & mobile) with zero horizontal overflow", async ({
    browser,
  }) => {
    mkdirSync(OUT_DIR, { recursive: true });
    const fx = buildAdminFixtures();

    for (const theme of ["light", "dark"]) {
      const dCtx = await browser.newContext({
        viewport: { width: 1440, height: 900 },
        colorScheme: theme,
      });
      const dPage = await dCtx.newPage();
      await installApiMocks(dPage, {
        user: USERS.admin,
        adminEvents: fx.adminEvents,
        adminClubs: fx.adminClubs,
        pendingClubLeads: fx.pendingClubLeads,
        clubBookings: fx.clubBookings,
      });
      await seedSession(dPage, { user: USERS.admin, theme });

      await dPage.goto("/admin");
      await expect(dPage.getByRole("heading", { name: "Admin Governance Console" })).toBeVisible();
      await dPage.screenshot({ path: `${OUT_DIR}/admin_dashboard_${theme}.png`, fullPage: true });

      // Reject Reason modal screenshot
      const evRow = dPage.locator("tr", { hasText: "Overlapping Robo Expo" });
      await evRow.getByRole("button", { name: "Reject" }).click();
      await expect(dPage.getByRole("dialog")).toBeVisible();
      await dPage.screenshot({ path: `${OUT_DIR}/admin_reject_modal_${theme}.png` });
      await dPage.keyboard.press("Escape");

      // Approve & Assign Lead confirm dialog screenshot
      const leadCard = dPage.getByTestId("pending-lead-lead-req-open");
      await leadCard.getByRole("button", { name: "Approve and assign" }).click();
      await expect(dPage.getByRole("dialog")).toBeVisible();
      await dPage.screenshot({ path: `${OUT_DIR}/admin_lead_confirm_${theme}.png` });
      await dPage.keyboard.press("Escape");

      await dCtx.close();

      // Mobile 390x844
      const mCtx = await browser.newContext({
        viewport: { width: 390, height: 844 },
        colorScheme: theme,
      });
      const mPage = await mCtx.newPage();
      await installApiMocks(mPage, {
        user: USERS.admin,
        adminEvents: fx.adminEvents,
        adminClubs: fx.adminClubs,
        pendingClubLeads: fx.pendingClubLeads,
        clubBookings: fx.clubBookings,
      });
      await seedSession(mPage, { user: USERS.admin, theme });

      await mPage.goto("/admin");
      await expect(mPage.getByRole("heading", { name: "Admin Governance Console" })).toBeVisible();
      const overflow = await mPage.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      expect(overflow).toBe(false);
      await mPage.screenshot({
        path: `${OUT_DIR}/admin_dashboard_mobile_${theme}.png`,
        fullPage: true,
      });
      await mCtx.close();
    }
  });
});
