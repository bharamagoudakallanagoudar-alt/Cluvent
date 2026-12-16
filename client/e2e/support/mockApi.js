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
  clubLead: {
    id: "lead1",
    name: "Rohan Kulkarni",
    email: "rohan.lead@bmsce.ac.in",
    role: "club_lead",
    clubId: "club1",
    profileComplete: true,
  },
  unassignedClubLead: {
    id: "lead2",
    name: "Neha Bhat",
    email: "neha.lead@bmsce.ac.in",
    role: "club_lead",
    clubId: null,
    profileComplete: true,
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
      sourceType: "volunteer",
      hoursWorkedSnapshot: 4,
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
  sourceTallies: {
    attendee: { total: 25, verified: 20, pending: 5 },
    volunteer: { total: 10, verified: 0, pending: 10 },
  },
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
          renderButton: function (element, options) {
            element.innerHTML = "";
            var btn = document.createElement("button");
            btn.type = "button";
            btn.style.width = options.width + "px";
            window.__gsiRenderedWidth = options.width;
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
    publicEventsRequests: 0,
    profileStatus: "unverified",
    ledgerStatus: {
      led1: { status: "pending", note: null },
      led2: { status: "verified", note: null },
      led3: { status: "rejected", note: "Certificate is unreadable." },
    },
    proctors: options.proctors ?? PROCTORS.map((proctor) => ({ ...proctor })),
    lastCreated: null,
    googleConsentAttempts: 0,
    lastLedgerPatch: null,
    lastProfilePatch: null,
    club: options.club ?? { id: "club1", name: "ACM BMSCE", description: "Computing chapter" },
    clubVenues: options.clubVenues ?? [
      { _id: "v1", name: "Auditorium 1", capacity: 350, active: true },
      { _id: "v2", name: "Seminar Hall B", capacity: 120, active: true },
    ],
    clubCategories: options.clubCategories ?? [
      {
        _id: "cat1",
        code: "TECH-WK",
        name: "Technical Workshop",
        groupName: "Technical Skills",
        options: [
          { optionKey: "participant", name: "Participant", points: 10 },
          { optionKey: "organizer", name: "Core Organizer", points: 20 },
          { optionKey: "EVENT_VOLUNTEER", name: "Event Volunteer", points: 10 },
        ],
      },
    ],
    clubEvents: options.clubEvents ?? [],
    clubBookings: options.clubBookings ?? [],
    clubAttendanceByEvent: options.clubAttendanceByEvent ?? {},
    clubRosterByEvent: options.clubRosterByEvent ?? {},
    clubVolunteerApplicationsByEvent: options.clubVolunteerApplicationsByEvent ?? {},
    clubPointsSummaryByEvent: options.clubPointsSummaryByEvent ?? {},
    clubCertificatesIssued: options.clubCertificatesIssued ?? {},
    clubRequests: [],
    adminEvents: options.adminEvents ?? [],
    pendingClubLeads: options.pendingClubLeads ?? [],
    adminClubs: options.adminClubs ?? [],
  };

  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (!url.pathname.startsWith("/api/")) {
      return route.continue();
    }
    const path = url.pathname;
    const method = request.method();

    if (path === "/api/legal/policy" && method === "GET") {
      return ok(route, { policyVersion: "2026-12-draft-1" });
    }

    if (path === "/api/auth/me") {
      if (state.user) return json(route, { success: true, data: { user: state.user } });
      return json(route, { success: false, message: "Unauthorized" }, 401);
    }

    if (path === "/api/auth/google" && method === "POST") {
      const payload = request.postDataJSON() || {};
      if (options.googleConsentRequired && state.googleConsentAttempts === 0) {
        state.googleConsentAttempts += 1;
        return json(route, {
          success: false,
          code: "CONSENT_REQUIRED",
          message: "Consent required. Accept the Privacy Policy and Terms to create your account.",
        }, 409);
      }
      if (options.googleConsentRequired && payload.consentAccepted !== true) {
        return json(route, { success: false, code: "CONSENT_REQUIRED", message: "Consent required." }, 409);
      }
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

    if (path === "/api/me/volunteer-applications") {
      return ok(route, { applications: options.volunteerApplications ?? state.volunteerApplications ?? [] });
    }

    if (/^\/api\/events\/[^/]+\/volunteer-applications$/.test(path) && method === "POST") {
      if (options.volunteerApplyError) return json(route, { success: false, code: options.volunteerApplyError, message: options.volunteerApplyError }, options.volunteerApplyError === "VOLUNTEER_SLOTS_FULL_OR_CLOSED" ? 409 : 400);
      const application = { _id: "vol-app-1", eventId: path.split("/")[3], role: request.postDataJSON()?.role || "Volunteer", status: "pending" };
      state.volunteerApplications = [...(state.volunteerApplications || []), application];
      return json(route, { success: true, data: { application } }, 201);
    }

    if (path === "/api/me/certificates") {
      return ok(route, { certificates: options.certificates ?? [] });
    }

    if (path === "/api/me/registrations") {
      const regs = typeof options.registrations === "function" ? options.registrations() : (options.registrations ?? []);
      return ok(route, { registrations: regs });
    }

    if (path === "/api/public/events") {
      state.publicEventsRequests += 1;
      const shouldFail = typeof options.publicEventsError === "function"
        ? options.publicEventsError({ requestCount: state.publicEventsRequests })
        : options.publicEventsError;
      if (shouldFail) {
        return json(route, { success: false, message: "Events are temporarily unavailable." }, 503);
      }
      return ok(route, { events: options.publicEvents ?? [] });
    }

    if (path === "/api/public/stats") {
      if (options.publicStatsError) {
        return json(route, { success: false, message: "Stats unavailable" }, 500);
      }
      return ok(
        route,
        options.publicStats ?? {
          upcomingEvents: 6,
          clubs: 8,
          registrations: 142,
          certificatesIssued: 94,
        }
      );
    }

    if (path === "/api/public/clubs") {
      if (options.publicClubsError) {
        return json(route, { success: false, message: "Clubs unavailable" }, 500);
      }
      const defaultClubs = [
        { id: "c1", name: "ACM Student Chapter", logo: "", description: "Competitive coding and systems talks." },
        { id: "c2", name: "IEEE BMSCE", logo: "", description: "Robotics, hardware builds, and workshops." },
        { id: "c3", name: "Ninaad Music Club", logo: "", description: "Campus concerts and acoustic evenings." },
        { id: "c4", name: "Protocol Club", logo: "", description: "Hack nights and open-source sprints." },
        { id: "c5", name: "Rotary Rotaract BMSCE", logo: "", description: "Community drives and blood donation camps." },
      ];
      return ok(route, { clubs: options.publicClubs ?? defaultClubs });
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
                "You already have 10 active upcoming registrations. Cancel one or wait for an event to end before registering again.",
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

    // --- Club Lead & Event Management Endpoints (T19b-1) ---
    if (options.onClubRequest) {
      let hookHandled = false;
      const hookJson = (...args) => {
        hookHandled = true;
        return json(...args);
      };
      const hookOk = (...args) => {
        hookHandled = true;
        return ok(...args);
      };
      const custom = await options.onClubRequest({
        route,
        request,
        url,
        path,
        method,
        state,
        json: hookJson,
        ok: hookOk,
      });
      if (hookHandled || custom === true) return custom;
    }

    if (path === "/api/club/summary" && method === "GET") {
      state.clubRequests.push(`${method} ${path}`);
      if (!state.user?.clubId) {
        return ok(route, {
          club: null,
          countsByStatus: { pending: 0, approved: 0, rejected: 0, cancelled: 0 },
          upcomingRegistrations: 0,
          attendanceRate: null,
        });
      }
      const countsByStatus = { pending: 0, approved: 0, rejected: 0, cancelled: 0 };
      let upcomingRegistrations = 0;
      const nowMs = Date.now();
      for (const ev of state.clubEvents) {
        if (ev.status in countsByStatus) countsByStatus[ev.status] += 1;
        if (ev.status === "approved" && !ev.archived && new Date(ev.startTime).getTime() > nowMs) {
          upcomingRegistrations += ev.registeredCount || 0;
        }
      }
      return ok(route, {
        club: state.club,
        countsByStatus,
        upcomingRegistrations,
        attendanceRate: options.clubAttendanceRate ?? 75,
      });
    }

    if (path === "/api/venues" && method === "GET") {
      return ok(route, { venues: state.clubVenues });
    }

    if (path === "/api/activity-categories" && method === "GET") {
      return ok(route, { categories: state.clubCategories });
    }

    if (path === "/api/venues/bookings" && method === "GET") {
      state.clubRequests.push(`${method} ${path}${url.search}`);
      const venueFilter = url.searchParams.get("venueId") || "";
      const filtered = state.clubBookings.filter((b) => {
        if (venueFilter) {
          const bVen = (typeof b.venueId === "object" ? b.venueId?._id : b.venueId)?.toString();
          if (bVen !== venueFilter) return false;
        }
        return true;
      });
      return ok(route, {
        month: url.searchParams.get("month") || "2026-12",
        bookings: filtered,
        truncated: Boolean(options.bookingsTruncated),
      });
    }

    if (path === "/api/events/check-conflict" && method === "POST") {
      const payload = request.postDataJSON();
      const sMs = new Date(payload.startTime).getTime();
      const eMs = new Date(payload.endTime).getTime();
      const conflict = state.clubBookings.find((b) => {
        const bVen = (typeof b.venueId === "object" ? b.venueId?._id : b.venueId)?.toString();
        if (bVen !== String(payload.venueId)) return false;
        if (payload.excludeEventId && (b.id || b._id)?.toString() === String(payload.excludeEventId)) {
          return false;
        }
        const bs = new Date(b.startTime).getTime();
        const be = new Date(b.endTime).getTime();
        return bs < eMs && be > sMs;
      });
      if (conflict) {
        return ok(route, {
          conflict: true,
          conflictingEvent: {
            _id: conflict.id || "conflict-1",
            startTime: conflict.startTime,
            endTime: conflict.endTime,
            venueId: { name: conflict.venueName },
          },
        });
      }
      return ok(route, { conflict: false, conflictingEvent: null });
    }

    if (path === "/api/events" && method === "GET") {
      state.clubRequests.push(`${method} ${path}${url.search}`);
      const status = url.searchParams.get("status");
      const pageNum = Math.max(1, Number(url.searchParams.get("page") || 1));
      const limit = Math.max(1, Number(url.searchParams.get("limit") || 10));
      let list = [...state.clubEvents];
      if (status && status !== "all") {
        list = list.filter((e) => e.status === status);
      }
      const total = list.length;
      const pages = Math.max(1, Math.ceil(total / limit));
      const slice = list.slice((pageNum - 1) * limit, pageNum * limit);
      return ok(route, {
        events: slice,
        pagination: { total, page: pageNum, limit, pages },
      });
    }

    if (path === "/api/events" && method === "POST") {
      const payload = request.postDataJSON();
      const venueObj = state.clubVenues.find((v) => v._id === payload.venueId) || state.clubVenues[0];
      const cat = state.clubCategories.find((c) => c._id === payload.activityCategoryId);
      const created = {
        _id: `ev-${Date.now()}`,
        title: payload.title,
        description: payload.description,
        category: payload.category,
        venueId: venueObj,
        startTime: payload.startTime,
        endTime: payload.endTime,
        registrationDeadline: payload.registrationDeadline,
        seatLimit: payload.seatLimit ?? null,
        registeredCount: 0,
        status: "pending",
        archived: false,
        skillsTagged: payload.skillsTagged || [],
        posterUrl: payload.posterUrl || "",
        pointsStatus: "none",
        volunteerRecruitment: payload.volunteerRecruitment || { enabled: false, required: 0, roles: [], deadline: null },
        activityCategorySnapshot: cat
          ? {
              categoryId: cat._id,
              categoryCode: cat.code,
              categoryName: cat.name,
              groupName: cat.groupName,
              defaultOptionKey: payload.activityOptionKey || cat.options[0]?.optionKey,
              options: cat.options,
            }
          : null,
      };
      state.clubEvents = [created, ...state.clubEvents];
      state.lastCreated = created;
      state.clubBookings = [
        ...state.clubBookings,
        {
          id: created._id,
          title: created.title,
          status: created.status,
          venueId: venueObj._id,
          venueName: venueObj.name,
          startTime: created.startTime,
          endTime: created.endTime,
          isOwnClub: true,
        },
      ];
      return ok(route, { event: created }, 201);
    }

    if (path.match(/^\/api\/events\/[^/]+$/) && method === "PUT") {
      const id = path.split("/")[3];
      const payload = request.postDataJSON();
      let updated = null;
      state.clubEvents = state.clubEvents.map((ev) => {
        if (ev._id !== id) return ev;
        const venueObj = payload.venueId
          ? state.clubVenues.find((v) => v._id === payload.venueId) || ev.venueId
          : ev.venueId;
        updated = { ...ev, ...payload, venueId: venueObj };
        return updated;
      });
      state.lastCreated = updated;
      if (!updated) return json(route, { success: false, message: "Event not found" }, 404);
      return ok(route, { event: updated });
    }

    if (path.match(/^\/api\/events\/[^/]+$/) && method === "DELETE") {
      const id = path.split("/")[3];
      state.clubEvents = state.clubEvents.map((ev) =>
        ev._id === id ? { ...ev, status: "cancelled", archived: true } : ev
      );
      state.clubBookings = state.clubBookings.filter((b) => (b.id || b._id) !== id);
      return ok(route, { message: "Event cancelled" });
    }

    if (path.match(/^\/api\/events\/[^/]+\/overview$/) && method === "GET") {
      const id = path.split("/")[3];
      const ev = state.clubEvents.find((e) => e._id === id);
      if (!ev) return json(route, { success: false, message: "Event not found" }, 404);
      const attendees = state.clubAttendanceByEvent[id] || [];
      const activeRegs = attendees.filter((a) => a.status !== "cancelled");
      const cancelledRegs = attendees.filter((a) => a.status === "cancelled");
      const attendedCount = activeRegs.filter((a) => a.attended).length;
      const certsCount = Object.keys(state.clubCertificatesIssued).filter((k) =>
        k.startsWith(`${id}:`)
      ).length;
      const ptsSummary = state.clubPointsSummaryByEvent[id] || {
        status: ev.pointsStatus === "credited" ? "submitted" : "not_submitted",
        pendingVerificationCount: 0,
        verifiedCount: 0,
        rejectedCount: 0,
      };
      return ok(route, {
        event: ev,
        stats: {
          registrationsCount: ev.registeredCount ?? activeRegs.length,
          cancelledRegistrationsCount: cancelledRegs.length,
          attendanceCount: attendedCount,
          certificatesIssuedCount: certsCount,
          pointsSummary: ptsSummary,
        },
      });
    }

    if (path.match(/^\/api\/events\/[^/]+\/attendance$/) && method === "GET") {
      const id = path.split("/")[3];
      const attendees = state.clubAttendanceByEvent[id] || [];
      const active = attendees.filter((a) => a.status !== "cancelled");
      const present = active.filter((a) => a.attended).length;
      const cancelled = attendees.filter((a) => a.status === "cancelled").length;
      return ok(route, {
        eventId: id,
        totalRegistered: active.length,
        totalPresent: present,
        totalAbsent: active.length - present,
        totalCancelled: cancelled,
        attendees,
      });
    }

    if (path.match(/^\/api\/events\/[^/]+\/volunteer-applications$/) && method === "GET") {
      const id = path.split("/")[3];
      state.clubRequests.push(`${method} ${path}`);
      if (options.volunteerRosterError) {
        return json(route, { success: false, message: "Volunteer roster unavailable" }, 500);
      }
      return ok(route, { applications: state.clubVolunteerApplicationsByEvent[id] || [] });
    }

    if (path.match(/^\/api\/events\/[^/]+\/volunteer-applications\/[^/]+\/review$/) && method === "PATCH") {
      const [, , , id, , applicationId] = path.split("/");
      const decision = request.postDataJSON()?.decision;
      const operation = decision === "approve" ? "approve" : "reject";
      const failure = options.volunteerOperationErrors?.[operation];
      if (failure) return json(route, { success: false, code: failure.code, message: failure.message || failure.code }, failure.status || 409);
      let updated = null;
      state.clubVolunteerApplicationsByEvent[id] = (state.clubVolunteerApplicationsByEvent[id] || []).map((application) => {
        if (String(application._id) !== applicationId) return application;
        updated = { ...application, status: decision === "approve" ? "approved" : "rejected" };
        return updated;
      });
      if (!updated) return json(route, { success: false, code: "APPLICATION_NOT_FOUND", message: "Application not found" }, 404);
      return ok(route, { application: updated });
    }

    if (path.match(/^\/api\/events\/[^/]+\/volunteer-applications\/[^/]+\/attendance$/) && method === "PATCH") {
      const [, , , id, , applicationId] = path.split("/");
      const payload = request.postDataJSON();
      const failure = options.volunteerOperationErrors?.attendance;
      if (failure) return json(route, { success: false, code: failure.code, message: failure.message || failure.code }, failure.status || 400);
      let updated = null;
      state.clubVolunteerApplicationsByEvent[id] = (state.clubVolunteerApplicationsByEvent[id] || []).map((application) => {
        if (String(application._id) !== applicationId) return application;
        updated = {
          ...application,
          attendanceStatus: payload.attendanceStatus,
          hoursWorked: payload.attendanceStatus === "attended" ? payload.hoursWorked : null,
        };
        return updated;
      });
      if (!updated) return json(route, { success: false, code: "APPLICATION_NOT_FOUND", message: "Application not found" }, 404);
      return ok(route, { application: updated });
    }

    if (path.match(/^\/api\/events\/[^/]+\/volunteer-applications\/[^/]+\/points$/) && method === "POST") {
      const [, , , id, , applicationId] = path.split("/");
      const failure = options.volunteerOperationErrors?.points;
      if (failure) return json(route, { success: false, code: failure.code, message: failure.message || failure.code }, failure.status || 409);
      let updated = null;
      state.clubVolunteerApplicationsByEvent[id] = (state.clubVolunteerApplicationsByEvent[id] || []).map((application) => {
        if (String(application._id) !== applicationId) return application;
        updated = {
          ...application,
          pointsLedgerId: "volunteer-ledger-1",
          pointsVerificationStatus: "pending",
        };
        return updated;
      });
      if (!updated) return json(route, { success: false, code: "APPLICATION_NOT_FOUND", message: "Application not found" }, 404);
      return json(route, { success: true, data: { application: updated } }, 201);
    }

    if (path.match(/^\/api\/events\/[^/]+\/points-roster$/) && method === "GET") {
      const id = path.split("/")[3];
      const ev = state.clubEvents.find((e) => e._id === id);
      if (!ev) return json(route, { success: false, message: "Event not found" }, 404);
      const roster = state.clubRosterByEvent[id] || [];
      return ok(route, { event: ev, roster });
    }

    if (path.match(/^\/api\/events\/[^/]+\/points-roster$/) && method === "PUT") {
      const id = path.split("/")[3];
      const payload = request.postDataJSON();
      const ev = state.clubEvents.find((e) => e._id === id);
      if (ev && ["credited", "crediting"].includes(ev.pointsStatus)) {
        return json(
          route,
          { success: false, message: "Roster cannot be edited after points submission." },
          400
        );
      }
      const roleMap = new Map(
        (payload.roster || []).map((item) => [String(item.registrationId), item.role])
      );
      state.clubRosterByEvent[id] = (state.clubRosterByEvent[id] || []).map((row) =>
        roleMap.has(String(row.registrationId))
          ? { ...row, role: roleMap.get(String(row.registrationId)) }
          : row
      );
      return json(route, { success: true, message: "Points roster saved." });
    }

    if (path.match(/^\/api\/events\/[^/]+\/points\/confirm$/) && method === "POST") {
      const id = path.split("/")[3];
      const ev = state.clubEvents.find((e) => e._id === id);
      if (!ev) return json(route, { success: false, message: "Event not found" }, 404);
      if (ev.pointsStatus === "credited") {
        return json(
          route,
          { success: false, message: "Points for this event have already been credited" },
          409
        );
      }
      const roster = state.clubRosterByEvent[id] || [];
      const attended = roster.filter((r) => r.attended);
      state.clubEvents = state.clubEvents.map((e) =>
        e._id === id ? { ...e, pointsStatus: "credited" } : e
      );
      state.clubPointsSummaryByEvent[id] = {
        status: "submitted",
        pendingVerificationCount: attended.length,
        verifiedCount: 0,
        rejectedCount: 0,
      };
      return json(route, {
        success: true,
        message: "Activity points submitted for Proctor verification.",
        data: {
          creditedCount: attended.length,
          skippedCount: 0,
          failedCount: 0,
          totalAttended: attended.length,
        },
      });
    }

    if (path.match(/^\/api\/events\/[^/]+\/certificates\/issue$/) && method === "POST") {
      const id = path.split("/")[3];
      const { registrationId } = request.postDataJSON();
      const key = `${id}:${registrationId}`;
      const existing = state.clubCertificatesIssued[key];
      if (existing) {
        return json(route, {
          success: true,
          message: "Certificate already issued",
          data: existing,
        });
      }
      const created = {
        _id: `cert-${registrationId}`,
        verificationId: `CLV-${String(registrationId).toUpperCase()}-2026`,
        issuedAt: new Date().toISOString(),
      };
      state.clubCertificatesIssued[key] = created;
      return json(
        route,
        {
          success: true,
          message: "Certificate issued successfully",
          data: created,
        },
        201
      );
    }

    if (path === "/api/attendance/scan" && method === "POST") {
      const { eventId, qrToken } = request.postDataJSON();
      const ev = state.clubEvents.find((e) => e._id === eventId);
      if (!ev || ev.status !== "approved") {
        return json(
          route,
          { success: false, message: "Event is not active or approved for check-in." },
          400
        );
      }
      const list = state.clubAttendanceByEvent[eventId] || [];
      const target = list.find((a) => a.qrToken === qrToken);
      if (!target) {
        return json(route, { success: false, message: "No matching registration for QR token." }, 404);
      }
      if (target.attended) {
        return json(
          route,
          { success: false, message: "Attendee is already checked in." },
          409
        );
      }
      target.attended = true;
      target.attendedAt = new Date().toISOString();
      return ok(route, { attendedAt: target.attendedAt });
    }

    // --- Admin Dashboard Endpoints (T19b-2-lite) ---
    if (options.onAdminRequest) {
      let adminHookHandled = false;
      const hookJson = (...args) => {
        adminHookHandled = true;
        return json(...args);
      };
      const hookOk = (...args) => {
        adminHookHandled = true;
        return ok(...args);
      };
      const custom = await options.onAdminRequest({
        route,
        request,
        url,
        path,
        method,
        state,
        json: hookJson,
        ok: hookOk,
      });
      if (adminHookHandled || custom === true) return custom;
    }

    if (path === "/api/admin/summary" && method === "GET") {
      const pendingEvents = state.adminEvents.filter((e) => e.status === "pending").length;
      const pendingClubLeads = state.pendingClubLeads.length;
      const approvedThisMonth = state.adminEvents.filter((e) => e.status === "approved").length;
      const upcomingEvents = state.adminEvents.filter(
        (e) => e.status === "approved" && new Date(e.startTime).getTime() >= Date.now()
      ).length;
      const distinctVenues = new Set(
        state.adminEvents
          .filter((e) => e.status === "approved" && new Date(e.startTime).getTime() >= Date.now())
          .map((e) => (typeof e.venueId === "object" ? e.venueId?._id : e.venueId))
          .filter(Boolean)
      );
      return ok(route, {
        pendingEvents,
        pendingClubLeads,
        approvedThisMonth,
        upcomingEvents,
        venuesInUse: distinctVenues.size,
        activeVenuesTotal: state.clubVenues.filter((v) => v.active).length,
      });
    }

    if ((path === "/api/admin/pending" || path === "/api/admin/events") && method === "GET") {
      const status = (url.searchParams.get("status") || "pending").toLowerCase();
      const pageNum = Math.max(1, Number(url.searchParams.get("page") || 1));
      const limit = Math.min(50, Math.max(1, Number(url.searchParams.get("limit") || 10)));
      const filtered =
        status === "all"
          ? [...state.adminEvents]
          : state.adminEvents.filter((e) => e.status === status);
      const total = filtered.length;
      const pages = Math.max(1, Math.ceil(total / limit));
      const slice = filtered.slice((pageNum - 1) * limit, pageNum * limit);
      return ok(route, {
        events: slice,
        pagination: { total, page: pageNum, limit, pages },
      });
    }

    if (path.match(/^\/api\/admin\/events\/[^/]+\/approve$/) && method === "POST") {
      const id = path.split("/")[4];
      const target = state.adminEvents.find((e) => (e._id || e.id) === id);
      if (!target) return json(route, { success: false, message: "Event not found" }, 404);
      if (target.status !== "pending") {
        return json(
          route,
          {
            success: false,
            message: `Event has already been decided (current status: '${target.status}')`,
          },
          409
        );
      }
      if (target.venueConflict?.conflict) {
        return json(
          route,
          {
            success: false,
            message: "Venue is already booked or contested by an earlier proposal",
          },
          409
        );
      }
      target.status = "approved";
      target.rejectionReason = null;
      state.clubBookings = [
        ...state.clubBookings,
        {
          id: target._id,
          venueId: typeof target.venueId === "object" ? target.venueId?._id : target.venueId,
          venueName: target.venueId?.name || "Auditorium 1",
          startTime: target.startTime,
          endTime: target.endTime,
          status: "approved",
          isOwnClub: false,
          title: target.title,
          clubName: target.clubId?.name || "Club",
        },
      ];
      return json(route, {
        success: true,
        message: "Event approved successfully",
        data: { event: target },
      });
    }

    if (path.match(/^\/api\/admin\/events\/[^/]+\/reject$/) && method === "POST") {
      const id = path.split("/")[4];
      const { reason } = request.postDataJSON();
      const target = state.adminEvents.find((e) => (e._id || e.id) === id);
      if (!target) return json(route, { success: false, message: "Event not found" }, 404);
      if (target.status !== "pending") {
        return json(
          route,
          {
            success: false,
            message: `Event has already been decided (current status: '${target.status}')`,
          },
          409
        );
      }
      if (typeof reason !== "string" || !reason.trim() || reason.trim().length > 500) {
        return json(
          route,
          { success: false, message: "Rejection reason is required (1..500 chars)" },
          400
        );
      }
      target.status = "rejected";
      target.rejectionReason = reason.trim();
      return json(route, {
        success: true,
        message: "Event rejected successfully",
        data: { event: target },
      });
    }

    if (path === "/api/admin/club-leads/pending" && method === "GET") {
      return ok(route, state.pendingClubLeads);
    }

    if (path === "/api/admin/clubs" && method === "GET") {
      return ok(route, { clubs: state.adminClubs });
    }

    if (path.match(/^\/api\/admin\/club-leads\/[^/]+\/approve$/) && method === "POST") {
      const id = path.split("/")[4];
      const { clubId } = request.postDataJSON();
      const lead = state.pendingClubLeads.find((l) => l.id === id);
      if (!lead) {
        return json(
          route,
          { success: false, message: "User is no longer in pending status" },
          409
        );
      }
      const club = state.adminClubs.find((c) => c.id === clubId);
      if (!club) return json(route, { success: false, message: "Club not found" }, 404);
      if (club.leadId !== null) {
        return json(
          route,
          { success: false, message: "Club is already assigned to another active lead" },
          409
        );
      }
      club.leadId = lead.id;
      club.leadName = lead.name;
      state.pendingClubLeads = state.pendingClubLeads.filter((l) => l.id !== id);
      return ok(route, {
        user: { ...lead, role: "club_lead", accountStatus: "active", clubId: club.id },
        message: "Club Lead approved successfully",
      });
    }

    if (path.match(/^\/api\/admin\/club-leads\/[^/]+\/reject$/) && method === "POST") {
      const id = path.split("/")[4];
      const { reason } = request.postDataJSON();
      const lead = state.pendingClubLeads.find((l) => l.id === id);
      if (!lead) {
        return json(
          route,
          { success: false, message: "User is no longer in pending status" },
          409
        );
      }
      if (typeof reason !== "string" || !reason.trim() || reason.trim().length > 500) {
        return json(
          route,
          { success: false, message: "Rejection reason is required (1..500 chars)" },
          400
        );
      }
      state.pendingClubLeads = state.pendingClubLeads.filter((l) => l.id !== id);
      return ok(route, {
        user: { ...lead, role: "club_lead", accountStatus: "rejected" },
        message: "Club Lead rejected successfully",
      });
    }

    // --- Password Reset Endpoints (FORGOT-PASSWORD) ---
    if (path === "/api/auth/forgot-password" && method === "POST") {
      if (options.onForgotPassword) {
        let handled = false;
        const res = await options.onForgotPassword({
          route,
          request,
          json: (...args) => {
            handled = true;
            return json(...args);
          },
        });
        if (handled || res === true) return res;
      }
      return json(route, {
        success: true,
        message:
          "If an eligible account with that email exists, a password reset link has been sent.",
      });
    }

    if (path === "/api/auth/reset-password" && method === "POST") {
      const payload = request.postDataJSON();
      if (options.onResetPassword) {
        let handled = false;
        const res = await options.onResetPassword({
          route,
          request,
          payload,
          json: (...args) => {
            handled = true;
            return json(...args);
          },
        });
        if (handled || res === true) return res;
      }
      if (!payload?.token || payload.token === "expired-or-used-token") {
        return json(
          route,
          { success: false, message: "Invalid or expired password reset token." },
          400
        );
      }
      if (typeof payload.password !== "string" || payload.password.length < 8) {
        return json(
          route,
          { success: false, message: "Password must be at least 8 characters long" },
          400
        );
      }
      return json(route, {
        success: true,
        message: "Password has been reset successfully. Please sign in with your new password.",
      });
    }

    return json(route, { success: false, message: `Unmocked endpoint: ${method} ${path}` }, 404);
  });

  return state;
}

export async function seedSession(page, { user, theme = "light" }) {
  await page.addInitScript(
    ({ sessionRole, sessionTheme, token }) => {
      try {
        sessionStorage.setItem("cv-intro", "1");
        localStorage.setItem("cluvent_theme", sessionTheme);
        if (sessionRole) {
          localStorage.setItem(`cluvent_token_${sessionRole}`, token);
          sessionStorage.setItem("cluvent_active_panel", sessionRole);
        }
      } catch {
        // ignore
      }
    },
    { sessionRole: user?.role || null, sessionTheme: theme, token: TOKEN }
  );
}

export async function expectPath(page, path) {
  await expect(page).toHaveURL(new RegExp(`${path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`));
}
