import { test, expect } from "@playwright/test";
import { USERS } from "./support/mockApi.js";

const TOKENS = {
  student: "tok-student",
  club_lead: "tok-club",
  admin: "tok-admin",
  proctor: "tok-proctor",
};

const USER_BY_TOKEN = {
  "tok-student": USERS.student,
  "tok-club": USERS.clubLead,
  "tok-admin": USERS.admin,
  "tok-proctor": USERS.proctor,
  "tok-student-old": USERS.student,
  "tok-student-new": USERS.student,
};

function installMultiRoleRouter(context, hooks = {}) {
  return context.route("**/*", async (route) => {
    const req = route.request();
    const url = new URL(req.url());

    // Stub Google Identity Services script cleanly for mocked Playwright tests
    if (url.hostname === "accounts.google.com") {
      return route.fulfill({
        status: 200,
        contentType: "application/javascript",
        body: `
          window.google = {
            accounts: {
              id: {
                initialize(cfg) { window.__gsiCallback = cfg.callback; },
                renderButton(el) {
                  el.innerHTML = '<button type="button" data-testid="mock-google-btn">Continue with Google</button>';
                  el.querySelector('button').addEventListener('click', function () {
                    if (typeof window.__gsiCallback === 'function') {
                      window.__gsiCallback({ credential: 'mock-proctor-google-id-token' });
                    }
                  });
                }
              }
            }
          };
        `,
      });
    }

    if (!url.pathname.startsWith("/api/")) {
      return route.continue();
    }

    const path = url.pathname;
    const method = req.method();
    const authHeader = req.headers()["authorization"] || "";
    const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : null;

    if (hooks.onApiRequest) {
      hooks.onApiRequest({ path, method, bearer });
    }

    const activeUser = bearer ? USER_BY_TOKEN[bearer] || null : null;

    if (typeof hooks.customHandler === "function") {
      const handled = await hooks.customHandler(route, { path, method, bearer, activeUser, url });
      if (handled) return;
    }

    const json = (body, status = 200) =>
      route.fulfill({
        status,
        contentType: "application/json",
        body: JSON.stringify(body),
      });

    // Public endpoints
    if (path === "/api/public/events") return json({ success: true, data: { events: [] } });
    if (path === "/api/public/stats") {
      return json({
        success: true,
        data: { upcomingEvents: 2, clubs: 4, registrations: 10, certificatesIssued: 5 },
      });
    }
    if (path === "/api/public/clubs") {
      return json({ success: true, data: { clubs: [] } });
    }
    if (path === "/api/public/calendar") {
      return json({ success: true, data: { events: [], truncated: false } });
    }

    // Auth endpoints
    if (path === "/api/auth/login" && method === "POST") {
      const body = req.postDataJSON() || {};
      const email = String(body.email || "").toLowerCase();
      if (email.includes("admin")) {
        return json({ success: true, data: { token: TOKENS.admin, user: USERS.admin } });
      }
      if (email.includes("lead")) {
        return json({ success: true, data: { token: TOKENS.club_lead, user: USERS.clubLead } });
      }
      if (email.includes("proctor")) {
        return json({ success: true, data: { token: TOKENS.proctor, user: USERS.proctor } });
      }
      return json({ success: true, data: { token: TOKENS.student, user: USERS.student } });
    }

    if (path === "/api/auth/google" && method === "POST") {
      const body = req.postDataJSON() || {};
      const user =
        body.idToken === "mock-student-google-id-token" ? USERS.student : USERS.proctor;
      return json({
        success: true,
        data: { token: TOKENS[user.role], user },
      });
    }

    if (path === "/api/auth/me") {
      if (!activeUser) {
        return json({ success: false, message: "Unauthorized" }, 401);
      }
      return json({ success: true, data: { user: activeUser } });
    }

    // Student endpoints (enforce role)
    if (path.startsWith("/api/me/")) {
      if (!activeUser) return json({ success: false, message: "Unauthorized" }, 401);
      if (activeUser.role !== "student") return json({ success: false, message: "Forbidden" }, 403);
      if (path === "/api/me/registrations") return json({ success: true, data: { registrations: [] } });
      if (path === "/api/me/certificates") return json({ success: true, data: { certificates: [] } });
      if (path === "/api/me/points") {
        return json({
          success: true,
          data: {
            pointsTotal: 35,
            pointsVerified: 20,
            pointsPendingVerification: 15,
            degreeTarget: 100,
            groupTallies: { collegeEvents: { points: 25, cap: 60 }, ngoVolunteering: { points: 10, cap: 40 } },
            ledger: [],
            profileVerification: { status: "verified", note: null },
          },
        });
      }
    }

    // Club endpoints (enforce role)
    if (path.startsWith("/api/club/")) {
      if (!activeUser) return json({ success: false, message: "Unauthorized" }, 401);
      if (activeUser.role !== "club_lead") return json({ success: false, message: "Forbidden" }, 403);
      if (path === "/api/club/summary") {
        return json({
          success: true,
          data: {
            club: { id: "club1", name: "ACM BMSCE" },
            counts: { pending: 1, approved: 2, rejected: 0, cancelled: 0 },
            upcomingRegistrations: 12,
            attendanceRate: 80,
          },
        });
      }
      if (path === "/api/club/events") {
        return json({
          success: true,
          data: { events: [], pagination: { total: 0, page: 1, limit: 10, pages: 1 } },
        });
      }
    }

    // Admin endpoints (enforce role)
    if (path.startsWith("/api/admin/")) {
      if (!activeUser) return json({ success: false, message: "Unauthorized" }, 401);
      if (activeUser.role !== "admin") return json({ success: false, message: "Forbidden" }, 403);
      if (path === "/api/admin/summary") {
        return json({
          success: true,
          data: {
            pendingEvents: 1,
            pendingClubLeads: 0,
            approvedThisMonth: 2,
            upcomingEvents: 3,
            venuesInUse: 1,
            activeVenuesTotal: 3,
          },
        });
      }
      if (path === "/api/admin/pending") {
        return json({
          success: true,
          data: { events: [], pagination: { total: 0, page: 1, limit: 10, pages: 1 } },
        });
      }
      if (path === "/api/admin/club-leads/pending") {
        return json({ success: true, data: { leads: [] } });
      }
      if (path === "/api/admin/clubs") {
        return json({ success: true, data: { clubs: [] } });
      }
    }

    // Proctor endpoints (enforce role)
    if (path.startsWith("/api/proctor/")) {
      if (!activeUser) return json({ success: false, message: "Unauthorized" }, 401);
      if (activeUser.role !== "proctor") return json({ success: false, message: "Forbidden" }, 403);
      if (path === "/api/proctor/summary") {
        return json({
          success: true,
          data: {
            totalAssigned: 5,
            profiles: { verified: 3, unverified: 1, needs_correction: 1 },
            points: { averagePoints: 25, pendingPointsVerifications: 2, belowThresholdCount: 1 },
          },
        });
      }
      if (path === "/api/proctor/students") {
        return json({
          success: true,
          data: { students: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 0 } },
        });
      }
    }

    if (path.startsWith("/api/venues")) {
      if (!activeUser) return json({ success: false, message: "Unauthorized" }, 401);
      return json({ success: true, data: { venues: [], events: [] } });
    }
    if (path.startsWith("/api/activity-categories")) {
      return json({ success: true, data: { categories: [] } });
    }

    return json({ success: false, message: `Unmocked endpoint: ${path}` }, 404);
  });
}

test.describe("Multi-Role Tab Isolation & Auth Safety", () => {
  test("student, club lead, admin, and proctor stay logged in simultaneously across tabs, refreshes, and new tabs with independent logout and shared '/' behavior", async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      reducedMotion: "reduce",
    });
    await context.addInitScript(() => {
      try {
        sessionStorage.setItem("cv-intro", "1");
      } catch {
        // ignore
      }
    });

    const recordedMeTokens = [];
    await installMultiRoleRouter(context, {
      onApiRequest({ path, bearer }) {
        if (path === "/api/auth/me" && bearer) {
          recordedMeTokens.push(bearer);
        }
      },
    });

    // Tab 1: Student logs in via /login
    const studentTab = await context.newPage();
    await studentTab.goto("/login");
    await studentTab.locator("#email").fill(USERS.student.email);
    await studentTab.locator("#password").fill("Password@123");
    await studentTab.getByRole("button", { name: /Sign In/i }).click();
    await expect(studentTab).toHaveURL(/\/student(\?|$)/);
    await expect(studentTab.getByRole("heading", { name: USERS.student.name })).toBeVisible();

    // Tab 2: Club Lead logs in via /club/login
    const clubTab = await context.newPage();
    await clubTab.goto("/club/login");
    await clubTab.locator("#email").fill(USERS.clubLead.email);
    await clubTab.locator("#password").fill("Password@123");
    await clubTab.getByRole("button", { name: /Sign In/i }).click();
    await expect(clubTab).toHaveURL(/\/club(\?|$)/);
    await expect(clubTab.getByRole("heading", { name: "ACM BMSCE" })).toBeVisible();

    // Tab 3: Admin logs in via /admin/login
    const adminTab = await context.newPage();
    await adminTab.goto("/admin/login");
    await adminTab.locator("#admin-email").fill(USERS.admin.email);
    await adminTab.locator("#admin-password").fill("Password@123");
    await adminTab.getByRole("button", { name: /Sign In/i }).click();
    await expect(adminTab).toHaveURL(/\/admin(\?|$)/);
    await expect(adminTab.getByRole("heading", { name: "Admin Governance Console" })).toBeVisible();

    // Tab 4: Proctor logs in via shared /login (even while Student is already logged in)
    const proctorTab = await context.newPage();
    await proctorTab.goto("/login");
    await expect(proctorTab.locator("#email")).toBeVisible();
    const googleBtn = proctorTab.getByTestId("mock-google-btn");
    await expect(googleBtn).toBeVisible();
    await googleBtn.click();
    await expect(proctorTab).toHaveURL(/\/proctor(\?|$)/);
    await expect(proctorTab.getByRole("heading", { name: "Proctor Dashboard" })).toBeVisible();

    // Return to Tab 1 (Student) and refresh: must stay Student, NEVER redirect to Admin/Club/Proctor
    recordedMeTokens.length = 0;
    await studentTab.reload();
    await expect(studentTab).toHaveURL(/\/student(\?|$)/);
    await expect(studentTab.getByRole("heading", { name: USERS.student.name })).toBeVisible();
    expect(recordedMeTokens.length).toBeGreaterThanOrEqual(1);
    expect(recordedMeTokens.every((t) => t === TOKENS.student)).toBe(true);

    // Refresh Tab 2, Tab 3, Tab 4: each persists independently
    await clubTab.reload();
    await expect(clubTab).toHaveURL(/\/club(\?|$)/);
    await adminTab.reload();
    await expect(adminTab).toHaveURL(/\/admin(\?|$)/);
    await proctorTab.reload();
    await expect(proctorTab).toHaveURL(/\/proctor(\?|$)/);

    // Open brand-new tabs directly to /admin, /club, /proctor, /student (fresh sessionStorage)
    const freshAdminTab = await context.newPage();
    await freshAdminTab.goto("/admin");
    await expect(freshAdminTab).toHaveURL(/\/admin(\?|$)/);
    await expect(freshAdminTab.getByRole("heading", { name: "Admin Governance Console" })).toBeVisible();
    await freshAdminTab.close();

    const freshProctorTab = await context.newPage();
    await freshProctorTab.goto("/proctor");
    await expect(freshProctorTab).toHaveURL(/\/proctor(\?|$)/);
    await expect(freshProctorTab.getByRole("heading", { name: "Proctor Dashboard" })).toBeVisible();
    await freshProctorTab.close();

    // Shared "/": tab from Club Lead navigating to "/" keeps Club Lead via sessionStorage
    await clubTab.getByRole("link", { name: "Cluvent Home" }).click();
    await expect(clubTab).toHaveURL(/\/$/);
    await expect(clubTab.getByTitle("Open Dashboard")).toContainText(USERS.clubLead.name);
    await clubTab.goBack();
    await expect(clubTab).toHaveURL(/\/club(\?|$)/);

    // Shared "/": fresh tab opened to "/" uses Student if present
    const freshHomeWithStudent = await context.newPage();
    await freshHomeWithStudent.goto("/");
    await expect(freshHomeWithStudent.getByTitle("Open Dashboard")).toContainText(USERS.student.name);
    await freshHomeWithStudent.close();

    // Sign out Admin in Tab 3 -> must NOT log out Student, Club Lead, or Proctor
    await adminTab.getByRole("button", { name: "Sign out" }).click();
    await expect(adminTab).toHaveURL(/\/admin\/login$/);

    await studentTab.reload();
    await expect(studentTab).toHaveURL(/\/student(\?|$)/);
    await clubTab.reload();
    await expect(clubTab).toHaveURL(/\/club(\?|$)/);
    await proctorTab.reload();
    await expect(proctorTab).toHaveURL(/\/proctor(\?|$)/);

    // Now sign out Student in Tab 1 -> Proctor remains logged in on /proctor,
    // /login shows clean guest login form (Proctor/Student can sign in), and fresh "/" shows guest view
    await studentTab.getByRole("button", { name: "Sign out" }).click();
    await expect(studentTab).toHaveURL(/\/login$/);

    const freshHomeGuest = await context.newPage();
    await freshHomeGuest.goto("/");
    await expect(freshHomeGuest.getByRole("button", { name: "Log in" })).toBeVisible();
    await expect(freshHomeGuest.getByTitle("Open Dashboard")).toHaveCount(0);
    await freshHomeGuest.close();

    // Verify /login when only Proctor is logged in allows Student login cleanly without removing Proctor
    await studentTab.locator("#email").fill(USERS.student.email);
    await studentTab.locator("#password").fill("Password@123");
    await studentTab.getByRole("button", { name: /Sign In/i }).click();
    await expect(studentTab).toHaveURL(/\/student(\?|$)/);
    await proctorTab.reload();
    await expect(proctorTab).toHaveURL(/\/proctor(\?|$)/);

    await context.close();
  });

  test("removes legacy cluvent_token without migrating and clears tampered role tokens", async ({
    browser,
  }) => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    await installMultiRoleRouter(context);

    const page = await context.newPage();
    await page.addInitScript(() => {
      sessionStorage.setItem("cv-intro", "1");
      localStorage.setItem("cluvent_token", "legacy-token-that-must-be-deleted");
      // Tamper: put a student token under admin's key, while student has valid student token
      localStorage.setItem("cluvent_token_admin", "tok-student");
      localStorage.setItem("cluvent_token_student", "tok-student");
    });

    // Opening /admin must reject tok-student for admin panel and redirect to /admin/login,
    // without touching cluvent_token_student
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/admin\/login$/);

    const storageState = await page.evaluate(() => ({
      legacy: localStorage.getItem("cluvent_token"),
      admin: localStorage.getItem("cluvent_token_admin"),
      student: localStorage.getItem("cluvent_token_student"),
    }));
    expect(storageState.legacy).toBeNull();
    expect(storageState.admin).toBeNull();
    expect(storageState.student).toBe("tok-student");

    await context.close();
  });

  test("late 401 from an old request does not remove a newer token on that panel", async ({
    browser,
  }) => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });

    let releaseOldRequest;
    const oldRequestGate = new Promise((resolve) => {
      releaseOldRequest = resolve;
    });

    await installMultiRoleRouter(context, {
      async customHandler(route, { path, bearer }) {
        if (path === "/api/me/points" && bearer === "tok-student-old") {
          await oldRequestGate;
          await route.fulfill({
            status: 401,
            contentType: "application/json",
            body: JSON.stringify({ success: false, message: "Old token expired" }),
          });
          return true;
        }
        return false;
      },
    });

    const page = await context.newPage();
    await page.addInitScript(() => {
      sessionStorage.setItem("cv-intro", "1");
      localStorage.setItem("cluvent_token_student", "tok-student-old");
      sessionStorage.setItem("cluvent_active_panel", "student");
    });

    await page.goto("/student");
    await expect(page.getByRole("heading", { name: USERS.student.name })).toBeVisible();

    // Simulate a newer login overwriting cluvent_token_student while the old points request was in flight
    await page.evaluate(() => {
      localStorage.setItem("cluvent_token_student", "tok-student-new");
    });
    releaseOldRequest();
    await page.waitForTimeout(200);

    // Newer login token must still be present and user must NOT be kicked to /login
    const tokenAfterLate401 = await page.evaluate(() =>
      localStorage.getItem("cluvent_token_student")
    );
    expect(tokenAfterLate401).toBe("tok-student-new");
    await expect(page).toHaveURL(/\/student(\?|$)/);

    await context.close();
  });

  test("stale /auth/me response from previous route does not overwrite newer route panel after navigation", async ({
    browser,
  }) => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });

    let releaseSlowStudentMe;
    const slowStudentMeGate = new Promise((resolve) => {
      releaseSlowStudentMe = resolve;
    });

    await installMultiRoleRouter(context, {
      async customHandler(route, { path, bearer }) {
        if (path === "/api/auth/me" && bearer === "tok-student") {
          await slowStudentMeGate;
          await route.fulfill({
            status: 401,
            contentType: "application/json",
            body: JSON.stringify({ success: false, message: "Expired student session" }),
          });
          return true;
        }
        return false;
      },
    });

    const page = await context.newPage();
    await page.addInitScript(() => {
      sessionStorage.setItem("cv-intro", "1");
      localStorage.setItem("cluvent_token_student", "tok-student");
      localStorage.setItem("cluvent_token_admin", "tok-admin");
    });

    // Navigate to /student (triggers slow student /auth/me), then immediately switch tab route to /admin
    await page.goto("/student");
    await page.evaluate(() => {
      window.history.pushState({}, "", "/admin");
      window.dispatchEvent(new PopStateEvent("popstate"));
    });

    await expect(page).toHaveURL(/\/admin$/);
    await expect(page.getByRole("heading", { name: "Admin Governance Console" })).toBeVisible();

    // Now release the old delayed failing student /auth/me response; Admin tab must stay completely unaffected
    releaseSlowStudentMe();
    await page.waitForTimeout(200);

    await expect(page).toHaveURL(/\/admin$/);
    await expect(page.getByRole("heading", { name: "Admin Governance Console" })).toBeVisible();
    const adminToken = await page.evaluate(() => localStorage.getItem("cluvent_token_admin"));
    expect(adminToken).toBe("tok-admin");

    await context.close();
  });
});
