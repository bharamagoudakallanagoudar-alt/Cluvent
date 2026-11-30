import { expect } from "@playwright/test";

export const TOKEN = "test-token";

export const USERS = {
  proctor: {
    id: "proctor1",
    name: "Dr. Meera Rao",
    email: "meera.rao@bmsce.ac.in",
    role: "proctor",
    profileComplete: true,
  },
  admin: {
    id: "admin1",
    name: "Faculty Admin",
    email: "admin@bmsce.ac.in",
    role: "admin",
    profileComplete: true,
  },
  student: {
    id: "student1",
    name: "Ananya Sharma",
    email: "ananya.cse23@bmsce.ac.in",
    role: "student",
    branch: "CSE",
    year: 3,
    section: "A",
    rollNo: "1BM23CS001",
    profileComplete: true,
    skillsEarned: { Python: 1 },
  },
};

const SEED_STUDENTS = [
  ["Ananya Sharma", "1BM23CS001", "CSE", "A", "verified", 42, 0],
  ["Nikhil Rao", "1BM23CS002", "CSE", "A", "needs_correction", 12, 2],
  ["Isha Menon", "1BM23CS003", "CSE", "B", "unverified", 8, 1],
  ["Rahul Verma", "1BM23CS004", "CSE", "B", "verified", 55, 0],
  ["Sneha Kulkarni", "1BM23CS005", "CSE", "A", "verified", 20, 0],
  ["Arjun Nair", "1BM23CS006", "CSE", "C", "unverified", 0, 3],
  ["Priya Desai", "1BM23CS007", "CSE", "C", "needs_correction", 9, 1],
  ["Kabir Singh", "1BM23CS008", "CSE", "A", "verified", 30, 0],
  ["Meghana Iyer", "1BM23CS009", "CSE", "B", "verified", 28, 0],
  ["Vikram Patil", "1BM23CS010", "CSE", "C", "unverified", 14, 2],
  ["Tara Joshi", "1BM23CS011", "CSE", "A", "verified", 61, 0],
  ["Dev Malhotra", "1BM23CS012", "CSE", "B", "needs_correction", 4, 4],
  ["Riya Gupta", "1BM23CS013", "CSE", "C", "verified", 33, 0],
  ["Aditya Bhat", "1BM23CS014", "CSE", "A", "unverified", 17, 1],
  ["Nandini Reddy", "1BM23CS015", "CSE", "B", "verified", 45, 0],
  ["Kiran Shetty", "1BM23CS016", "CSE", "C", "needs_correction", 7, 2],
  ["Om Prakash", "1BM23CS017", "CSE", "A", "verified", 22, 0],
  ["Lavanya Rao", "1BM23CS018", "CSE", "B", "unverified", 5, 5],
  ["Siddharth Jain", "1BM23CS019", "CSE", "C", "verified", 39, 0],
  ["Anjali Nayak", "1BM23CS020", "CSE", "A", "verified", 26, 1],
  ["Mohit Saxena", "1BM23CS021", "CSE", "B", "unverified", 11, 2],
];

export const STUDENTS = SEED_STUDENTS.map(
  ([name, rollNo, branch, section, status, pointsTotal, pendingPointsCount], index) => ({
    id: `student${index + 1}`,
    name,
    email: `${rollNo.toLowerCase()}@bmsce.ac.in`,
    rollNo,
    branch,
    year: 3,
    section,
    pointsTotal,
    profileVerification: {
      status,
      note: status === "needs_correction" ? "Please correct your registered section." : null,
    },
    pendingPointsCount,
  })
);

export const SUMMARY = {
  totalAssigned: 42,
  profiles: { verified: 20, unverified: 15, needs_correction: 7 },
  points: {
    averagePoints: 18,
    belowThresholdCount: 12,
    pendingPointsVerifications: 5,
  },
};

const EVENT_ONE = {
  _id: "ev1",
  title: "Campus Hackathon 2026",
  startTime: "2026-10-10T04:30:00.000Z",
  endTime: "2026-10-10T13:30:00.000Z",
  venueId: { _id: "venue1", name: "Seminar Hall 1" },
  skillsTagged: ["React", "Node.js"],
  activityCategorySnapshot: { categoryName: "Technical", categoryMaxPoints: 20 },
};

export const DETAIL = {
  student: {
    ...STUDENTS[0],
    profileVerification: { status: "unverified", note: null, verifiedAt: null },
  },
  points: {
    pointsTotal: 35,
    groupTallies: {
      collegeEvents: { points: 25, cap: 60 },
      ngoVolunteering: { points: 10, cap: 40 },
    },
    categoryBreakdown: { TECH: 15, CULTURE: 10, NGO: 10 },
  },
  ledger: [
    {
      _id: "led1",
      eventId: EVENT_ONE,
      points: 10,
      role: "Participant",
      categoryCode: "TECH",
      status: "credited",
      verification: { status: "pending", note: null, at: null },
    },
    {
      _id: "led2",
      eventId: {
        ...EVENT_ONE,
        _id: "ev2",
        title: "Cultural Night",
        activityCategorySnapshot: { categoryName: "Cultural", categoryMaxPoints: 20 },
      },
      points: 15,
      role: "Participant",
      categoryCode: "CULTURE",
      status: "credited",
      verification: {
        status: "verified",
        note: null,
        at: "2026-10-12T09:00:00.000Z",
      },
    },
    {
      _id: "led3",
      eventId: {
        ...EVENT_ONE,
        _id: "ev3",
        title: "Beach Cleanup",
        activityCategorySnapshot: { categoryName: "NGO", categoryMaxPoints: 20 },
      },
      points: 10,
      role: "Volunteer",
      categoryCode: "NGO",
      status: "revoked",
      verification: {
        status: "rejected",
        note: "Certificate is unreadable.",
        at: "2026-10-14T09:00:00.000Z",
      },
    },
  ],
  registrations: [
    {
      _id: "reg1",
      attended: true,
      status: "registered",
      attendedAt: "2026-10-10T14:00:00.000Z",
      eventId: EVENT_ONE,
    },
  ],
  certificates: [
    {
      _id: "cert1",
      eventTitle: "Campus Hackathon 2026",
      verificationId: "CLV-HACK-2026-001",
      issuedAt: "2026-10-11T09:00:00.000Z",
    },
  ],
};

export const POINTS_DATA = {
  pointsTotal: 35,
  pointsVerified: 20,
  pointsPendingVerification: 10,
  degreeTarget: 100,
  isLateralEntry: false,
  groupTallies: {
    collegeEvents: { points: 25, cap: 60 },
    ngoVolunteering: { points: 10, cap: 40 },
  },
  categoryBreakdown: { TECH: 15, CULTURE: 10, NGO: 10 },
  profileVerification: {
    status: "needs_correction",
    note: "Add your section to your profile.",
  },
  ledger: [
    {
      _id: "led1",
      eventId: { ...EVENT_ONE, skillsTagged: ["React"] },
      points: 10,
      creditedAt: "2026-10-10T14:00:00.000Z",
      status: "credited",
      verification: { status: "pending", note: null, at: null },
    },
    {
      _id: "led2",
      eventId: {
        ...EVENT_ONE,
        _id: "ev2",
        title: "Cultural Night",
        skillsTagged: ["Anchoring"],
      },
      points: 15,
      creditedAt: "2026-10-12T14:00:00.000Z",
      status: "credited",
      verification: { status: "verified", note: null, at: "2026-10-13T09:00:00.000Z" },
    },
    {
      _id: "led3",
      eventId: {
        ...EVENT_ONE,
        _id: "ev3",
        title: "Beach Cleanup",
        skillsTagged: ["Volunteering"],
      },
      points: 10,
      creditedAt: "2026-10-14T14:00:00.000Z",
      status: "revoked",
      verification: {
        status: "rejected",
        note: "Certificate is unreadable.",
        at: "2026-10-15T09:00:00.000Z",
      },
    },
  ],
};

export const PROCTORS = [
  {
    id: "proctor1",
    name: "Dr. Meera Rao",
    email: "meera.rao@bmsce.ac.in",
    role: "proctor",
    accountStatus: "active",
    assignments: [
      { id: "a1", branch: "CSE", batch: "23", sections: ["A", "B"], active: true },
    ],
    studentCount: 84,
    createdAt: "2026-09-01T09:00:00.000Z",
  },
  {
    id: "proctor2",
    name: "Prof. Suresh Kamath",
    email: "suresh.kamath@bmsce.ac.in",
    role: "proctor",
    accountStatus: "active",
    assignments: [
      { id: "a2", branch: "ECE", batch: "24", sections: ["C"], active: true },
    ],
    studentCount: 31,
    createdAt: "2026-09-05T09:00:00.000Z",
  },
  {
    id: "proctor3",
    name: "Dr. Asha Hegde",
    email: "asha.hegde@bmsce.ac.in",
    role: "proctor",
    accountStatus: "suspended",
    assignments: [
      { id: "a3", branch: "ISE", batch: "22", sections: ["A"], active: true },
    ],
    studentCount: 18,
    createdAt: "2026-08-20T09:00:00.000Z",
  },
];

function json(route, body, status = 200, headers = {}) {
  return route.fulfill({
    status,
    contentType: "application/json",
    headers,
    body: JSON.stringify(body),
  });
}

function ok(route, data, status = 200) {
  return json(route, { success: true, data }, status);
}

export async function mockGoogleSdk(page) {
  await page.route("https://accounts.google.com/gsi/client*", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/javascript",
      body: `
        window.google = { accounts: { id: {
          initialize: function (config) { window.__gsiCallback = config.callback; },
          renderButton: function (element) {
            element.innerHTML = "";
            var btn = document.createElement("button");
            btn.type = "button";
            btn.textContent = "Continue with Google";
            btn.setAttribute("data-testid", "mock-google-button");
            btn.onclick = function () {
              if (window.__gsiCallback) window.__gsiCallback({ credential: "mock-credential" });
            };
            element.appendChild(btn);
          }
        } } };
      `,
    })
  );
}

export async function installApiMocks(page, options = {}) {
  const state = {
    user: options.user ?? null,
    profileStatus: "unverified",
    ledgerStatus: {
      led1: { status: "pending", note: null },
      led2: { status: "verified", note: null },
      led3: { status: "rejected", note: "Certificate is unreadable." },
    },
    proctors: options.proctors ?? PROCTORS.map((proctor) => ({ ...proctor })),
    lastCreated: null,
    lastLedgerPatch: null,
    lastProfilePatch: null,
  };

  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (!url.pathname.startsWith("/api/")) {
      return route.continue();
    }
    const path = url.pathname;
    const method = request.method();

    if (path === "/api/auth/me") {
      if (state.user) return json(route, { success: true, data: { user: state.user } });
      return json(route, { success: false, message: "Unauthorized" }, 401);
    }

    if (path === "/api/auth/google" && method === "POST") {
      const user = options.googleUser ?? USERS.proctor;
      state.user = user;
      return json(route, { success: true, data: { token: TOKEN, user } });
    }

    if (path === "/api/auth/login" && method === "POST") {
      const user = options.passwordUser ?? USERS.student;
      state.user = user;
      return json(route, { success: true, data: { token: TOKEN, user } });
    }

    if (path === "/api/proctor/summary") {
      return ok(route, SUMMARY);
    }

    if (path === "/api/proctor/students") {
      const pageNum = Number(url.searchParams.get("page") || 1);
      const limit = Number(url.searchParams.get("limit") || 20);
      const search = (url.searchParams.get("search") || "").toLowerCase();
      const section = url.searchParams.get("section") || "";
      const profileStatus = url.searchParams.get("profileStatus") || "";
      const belowPoints = url.searchParams.get("belowPoints");
      const sortBy = url.searchParams.get("sortBy") || "rollNo";
      const order = url.searchParams.get("order") || "asc";

      let rows = STUDENTS.filter((student) => {
        if (search && !`${student.name} ${student.rollNo}`.toLowerCase().includes(search)) {
          return false;
        }
        if (section && student.section !== section) return false;
        if (profileStatus && student.profileVerification.status !== profileStatus) return false;
        if (belowPoints !== null && belowPoints !== "" && student.pointsTotal >= Number(belowPoints)) {
          return false;
        }
        return true;
      });

      rows = [...rows].sort((a, b) => {
        const left = sortBy === "pointsTotal" ? a.pointsTotal : a[sortBy];
        const right = sortBy === "pointsTotal" ? b.pointsTotal : b[sortBy];
        const comparison = typeof left === "string" ? left.localeCompare(right) : left - right;
        return order === "desc" ? -comparison : comparison;
      });

      const total = rows.length;
      const totalPages = Math.max(1, Math.ceil(total / limit));
      const pageRows = rows.slice((pageNum - 1) * limit, pageNum * limit);

      return ok(route, {
        students: pageRows,
        pagination: { page: pageNum, limit, total, totalPages },
      });
    }

    if (path === "/api/proctor/students/student1" && method === "GET") {
      return ok(route, {
        ...DETAIL,
        student: {
          ...DETAIL.student,
          profileVerification: {
            ...DETAIL.student.profileVerification,
            status: state.profileStatus,
          },
        },
        ledger: DETAIL.ledger.map((row) => ({
          ...row,
          verification: {
            ...row.verification,
            ...(state.ledgerStatus[row._id] || {}),
          },
        })),
      });
    }

    if (path === "/api/proctor/students/student1/profile-verification" && method === "PATCH") {
      state.lastProfilePatch = request.postDataJSON();
      state.profileStatus = state.lastProfilePatch.status;
      return ok(route, { student: { ...DETAIL.student, profileVerification: { status: state.profileStatus } } });
    }

    if (path === "/api/proctor/points/led1/verification" && method === "PATCH") {
      state.lastLedgerPatch = request.postDataJSON();
      state.ledgerStatus.led1 = {
        status: state.lastLedgerPatch.status,
        note: state.lastLedgerPatch.note ?? null,
      };
      return ok(route, { ledger: { _id: "led1", status: state.lastLedgerPatch.status } });
    }

    if (path === "/api/me/points") {
      return ok(route, options.pointsData ?? POINTS_DATA);
    }

    if (path === "/api/me/certificates") {
      return ok(route, { certificates: options.certificates ?? [] });
    }

    if (path === "/api/me/registrations") {
      const regs = typeof options.registrations === "function" ? options.registrations() : (options.registrations ?? []);
      return ok(route, { registrations: regs });
    }

    if (path === "/api/public/events") {
      return ok(route, { events: options.publicEvents ?? [] });
    }

    if (path.match(/^\/api\/events\/([^/]+)\/register$/)) {
      const eventId = path.split("/")[3];
      if (method === "POST") {
        if (typeof options.onRegister === "function") {
          return options.onRegister(route, request, eventId);
        }
        if (options.registerLimitReached) {
          return json(
            route,
            {
              success: false,
              code: "ACTIVE_REGISTRATION_LIMIT",
              message:
                "You already have 5 active upcoming registrations. Cancel one or wait for an event to end before registering again.",
            },
            409
          );
        }
        if (options.registerRateLimited) {
          return json(
            route,
            {
              success: false,
              code: "REGISTRATION_RATE_LIMITED",
              message: "Too many registrations. Please wait before trying again.",
            },
            429,
            { "Retry-After": "60" }
          );
        }
        if (options.registerFull) {
          return json(
            route,
            {
              success: false,
              message: "Event is full or no longer accepting registrations",
            },
            409
          );
        }
        return json(
          route,
          {
            success: true,
            message: "Registered successfully",
            data: {
              registration: { _id: "reg-new", eventId, status: "registered" },
              remainingSeats: 4,
            },
          },
          201
        );
      }

      if (method === "DELETE") {
        if (typeof options.onCancel === "function") {
          return options.onCancel(route, request, eventId);
        }
        if (options.cancelAlreadyStarted) {
          return json(
            route,
            {
              success: false,
              code: "EVENT_ALREADY_STARTED",
              message: "Registration cannot be cancelled after the event has started",
            },
            409
          );
        }
        if (options.cancelDelayMs) {
          await new Promise((r) => setTimeout(r, options.cancelDelayMs));
        }
        return json(
          route,
          {
            success: true,
            message: "Registration cancelled successfully",
            data: {
              registration: { _id: "reg-cancel", eventId, status: "cancelled" },
            },
          },
          200
        );
      }
    }

    if (path.match(/^\/api\/events\/([^/]+)\/qr$/) && method === "GET") {
      if (options.qr404) {
        return json(route, { success: false, message: "No registration found" }, 404);
      }
      return json(route, { success: true, data: { qrToken: "mock-qr", attended: false } });
    }

    if (path === "/api/public/calendar") {
      const month = url.searchParams.get("month") || "";
      const evs = typeof options.calendarEvents === "function"
        ? options.calendarEvents(month)
        : (options.calendarEvents ?? []);
      return ok(route, { events: evs, truncated: false });
    }

    if (path === "/api/admin/proctors" && method === "GET") {
      return ok(route, { proctors: state.proctors });
    }

    if (path === "/api/admin/proctors" && method === "POST") {
      const payload = request.postDataJSON();
      state.lastCreated = payload;
      if (options.overlapOnCreate) {
        return json(
          route,
          {
            success: false,
            message: "Assignment overlap detected",
            data: {
              hasOverlap: true,
              conflictingBranch: "CSE",
              conflictingBatch: "23",
              conflictingSection: "A",
            },
          },
          409
        );
      }
      const created = {
        id: "proctor-new",
        name: payload.name,
        email: payload.email,
        role: "proctor",
        accountStatus: "active",
        assignments: payload.assignments.map((assignment, index) => ({
          id: `new-${index}`,
          ...assignment,
          active: true,
        })),
        studentCount: 0,
      };
      state.proctors = [created, ...state.proctors];
      return ok(route, { proctor: created }, 201);
    }

    if (path.match(/^\/api\/admin\/proctors\/[^/]+\/assignments$/) && method === "PUT") {
      const id = path.split("/")[4];
      const payload = request.postDataJSON();
      state.proctors = state.proctors.map((proctor) =>
        proctor.id === id
          ? {
              ...proctor,
              assignments: payload.assignments.map((assignment, index) => ({
                id: `${id}-${index}`,
                ...assignment,
                active: true,
              })),
            }
          : proctor
      );
      return ok(route, { assignments: [] });
    }

    if (path.match(/^\/api\/admin\/proctors\/[^/]+\/status$/) && method === "PATCH") {
      const id = path.split("/")[4];
      const payload = request.postDataJSON();
      state.proctors = state.proctors.map((proctor) =>
        proctor.id === id ? { ...proctor, accountStatus: payload.status } : proctor
      );
      return ok(route, { proctor: state.proctors.find((proctor) => proctor.id === id) });
    }

    return json(route, { success: false, message: `Unmocked endpoint: ${method} ${path}` }, 404);
  });

  return state;
}

export async function seedSession(page, { user, theme = "light" }) {
  await page.addInitScript(
    ({ sessionUser, sessionTheme, token }) => {
      try {
        sessionStorage.setItem("cv-intro", "1");
        localStorage.setItem("cluvent_theme", sessionTheme);
        if (sessionUser) localStorage.setItem("cluvent_token", token);
      } catch {
        // ignore
      }
    },
    { sessionUser: Boolean(user), sessionTheme: theme, token: TOKEN }
  );
}

export async function expectPath(page, path) {
  await expect(page).toHaveURL(new RegExp(`${path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`));
}
