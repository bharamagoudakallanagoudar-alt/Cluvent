import { test, expect } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { USERS, installApiMocks, seedSession } from "./support/mockApi.js";

const SCREENSHOT_DIR = "docs/screenshots/sec2b";

const SAMPLE_FUTURE_EVENT = {
  _id: "ev_future_1",
  id: "ev_future_1",
  title: "Cloud Native Hackathon 2026",
  description: "A hands-on hackathon building resilient microservices.",
  category: "Technical",
  startTime: "2026-12-20T10:00:00.000Z",
  endTime: "2026-12-20T16:00:00.000Z",
  seatLimit: 50,
  registeredCount: 40,
  seatsLeft: 10,
  status: "approved",
  venueId: { _id: "v1", name: "Auditorium 1" },
  venueName: "Auditorium 1",
  clubId: { _id: "c1", name: "Cloud Club" },
  clubName: "Cloud Club",
  activityPoints: 5,
  skillsTagged: ["Docker", "Kubernetes"],
};

const SAMPLE_STARTED_EVENT = {
  _id: "ev_started_1",
  id: "ev_started_1",
  title: "AI In Medicine Workshop",
  description: "Exploring transformers in clinical diagnostic imaging.",
  category: "Technical",
  startTime: "2026-01-01T04:30:00.000Z",
  endTime: "2026-01-01T10:30:00.000Z",
  seatLimit: 30,
  registeredCount: 25,
  seatsLeft: 5,
  status: "approved",
  venueId: { _id: "v2", name: "Seminar Hall 2" },
  venueName: "Seminar Hall 2",
  clubId: { _id: "c2", name: "AI Club" },
  clubName: "AI Club",
  activityPoints: 4,
};

test.describe("SEC-2b: Registration Limits and Cancellation Flows", () => {
  test.beforeAll(() => {
    mkdirSync(SCREENSHOT_DIR, { recursive: true });
  });

  test("1. ACTIVE_REGISTRATION_LIMIT shows server message and link to my registrations without zeroing seats", async ({
    page,
  }) => {
    await installApiMocks(page, {
      user: USERS.student,
      publicEvents: [SAMPLE_FUTURE_EVENT],
      registerLimitReached: true,
    });
    await seedSession(page, { user: USERS.student });

    await page.goto("/");
    await page.getByRole("button", { name: "View details →" }).first().click();

    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("heading", { name: "Cloud Native Hackathon 2026" })).toBeVisible();

    // Verify initial seats left
    await expect(dialog.getByText("10 seats left")).toBeVisible();

    // Click Register as Participant
    const registerBtn = dialog.getByRole("button", { name: "Register as Participant" });
    await expect(registerBtn).toBeVisible();
    await registerBtn.click();

    // Verify limit message is shown
    const alertBox = dialog.getByText(/You already have 10 active upcoming registrations/i);
    await expect(alertBox).toBeVisible();

    // Verify link to My Registrations is displayed
    const myRegsLink = dialog.getByRole("button", { name: /View My Registrations/i });
    await expect(myRegsLink).toBeVisible();

    // Verify seats did NOT get zeroed out to "This event is now full."
    await expect(dialog.getByText("This event is now full.")).not.toBeVisible();
    await expect(dialog.getByText("10 seats left")).toBeVisible();

    // Click View My Registrations -> navigates to /student
    await myRegsLink.click();
    await expect(page).toHaveURL(/\/student/);
  });

  test("2. REGISTRATION_RATE_LIMITED 429 displays cooldown countdown and disables button", async ({
    page,
  }) => {
    await installApiMocks(page, {
      user: USERS.student,
      publicEvents: [SAMPLE_FUTURE_EVENT],
      registerRateLimited: true,
    });
    await seedSession(page, { user: USERS.student });

    await page.goto("/");
    await page.getByRole("button", { name: "View details →" }).first().click();

    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();

    const registerBtn = dialog.getByRole("button", { name: "Register as Participant" });
    await registerBtn.click();

    // Verify countdown label
    await expect(dialog.getByRole("button", { name: /Try again in \d+s/i })).toBeVisible();
    await expect(dialog.getByRole("button", { name: /Try again in \d+s/i })).toBeDisabled();
  });

  test("3. Event full 409 displays 'This event is now full.' and zeroes seatsLeft", async ({
    page,
  }) => {
    await installApiMocks(page, {
      user: USERS.student,
      publicEvents: [SAMPLE_FUTURE_EVENT],
      registerFull: true,
      qr404: true,
    });
    await seedSession(page, { user: USERS.student });

    await page.goto("/");
    await page.getByRole("button", { name: "View details →" }).first().click();

    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();

    const registerBtn = dialog.getByRole("button", { name: "Register as Participant" });
    await registerBtn.click();

    // Verify full error message
    await expect(dialog.getByText("This event is now full.")).toBeVisible();
    await expect(dialog.getByText("0 seats left")).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Event Full" })).toBeDisabled();
  });

  test("4. Cancel registration success flow from dashboard with confirmation dialog", async ({
    page,
  }) => {
    const activeReg = {
      _id: "reg_future_1",
      eventId: SAMPLE_FUTURE_EVENT,
      status: "registered",
      attended: false,
    };

    let cancelCalled = false;
    await installApiMocks(page, {
      user: USERS.student,
      registrations: [activeReg],
      onCancel: async (route, req, eventId) => {
        cancelCalled = true;
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            success: true,
            message: "Registration cancelled successfully",
            data: { registration: { _id: "reg_future_1", eventId, status: "cancelled" } },
          }),
        });
      },
    });
    await seedSession(page, { user: USERS.student });

    await page.goto("/student");
    const myRegs = page.getByTestId("section-my-registrations");
    await expect(myRegs).toBeVisible();
    await expect(myRegs.getByText("Cloud Native Hackathon 2026")).toBeVisible();

    // Click Cancel button
    const cancelBtn = myRegs.getByRole("button", { name: "Cancel" });
    await expect(cancelBtn).toBeVisible();
    await cancelBtn.click();

    // Dialog appears
    const dialog = page.getByRole("alertdialog");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("heading", { name: "Cancel Registration?" })).toBeVisible();
    await expect(dialog.getByText(/Are you sure you want to cancel your seat/i)).toBeVisible();

    // Test Escape key closes dialog without cancelling
    await page.keyboard.press("Escape");
    await expect(dialog).not.toBeVisible();
    expect(cancelCalled).toBe(false);

    // Reopen dialog and confirm cancel
    await cancelBtn.click();
    await expect(dialog).toBeVisible();
    const confirmBtn = dialog.getByRole("button", { name: "Confirm Cancel" });
    await confirmBtn.click();

    // Dialog closes and cancel was processed
    await expect(dialog).not.toBeVisible();
    expect(cancelCalled).toBe(true);
  });

  test("5. Cancel after event start (EVENT_ALREADY_STARTED 409) shows error banner and hides button for started events", async ({
    page,
  }) => {
    const activeReg = {
      _id: "reg_future_started",
      eventId: SAMPLE_FUTURE_EVENT,
      status: "registered",
      attended: false,
    };

    const pastReg = {
      _id: "reg_past_1",
      eventId: SAMPLE_STARTED_EVENT,
      status: "registered",
      attended: false,
    };

    await installApiMocks(page, {
      user: USERS.student,
      registrations: [activeReg, pastReg],
      cancelAlreadyStarted: true,
    });
    await seedSession(page, { user: USERS.student });

    await page.goto("/student");
    await expect(page.getByTestId("section-my-registrations")).toBeVisible();

    // Notice: for the past started event, Cancel button should NOT be rendered
    const pastItem = page.locator("div").filter({ hasText: "AI In Medicine Workshop" }).first();
    await expect(pastItem.getByRole("button", { name: "Cancel" })).not.toBeVisible();

    // For the future event, click Cancel
    const futureItem = page.locator("div").filter({ hasText: "Cloud Native Hackathon 2026" }).first();
    const cancelBtn = futureItem.getByRole("button", { name: "Cancel" });
    await cancelBtn.click();

    const dialog = page.getByRole("alertdialog");
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Confirm Cancel" }).click();

    // Server returns EVENT_ALREADY_STARTED 409 -> error displayed inside dialog
    await expect(
      dialog.getByText("Registration cannot be cancelled after the event has started")
    ).toBeVisible();
  });

  test("6. Double-click protection disables buttons and displays spinner while request is in flight", async ({
    page,
  }) => {
    const activeReg = {
      _id: "reg_future_1",
      eventId: SAMPLE_FUTURE_EVENT,
      status: "registered",
      attended: false,
    };

    let callCount = 0;
    await installApiMocks(page, {
      user: USERS.student,
      registrations: [activeReg],
      onCancel: async (route, req, eventId) => {
        callCount++;
        // Delay response by 600ms to allow observing disabled state
        await new Promise((r) => setTimeout(r, 600));
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            success: true,
            data: { registration: { _id: "reg_future_1", eventId, status: "cancelled" } },
          }),
        });
      },
    });
    await seedSession(page, { user: USERS.student });

    await page.goto("/student");
    await page.getByRole("button", { name: "Cancel" }).click();

    const dialog = page.getByRole("alertdialog");
    const confirmBtn = dialog.getByRole("button", { name: "Confirm Cancel" });

    // Click confirm
    await confirmBtn.click();

    // While in flight, confirm button should show "Cancelling..." and be disabled
    await expect(dialog.getByRole("button", { name: "Cancelling..." })).toBeDisabled();
    await expect(dialog.getByRole("button", { name: "Keep Registration" })).toBeDisabled();

    // Wait for resolution
    await expect(dialog).not.toBeVisible();
    expect(callCount).toBe(1);
  });

  test("7. Cancelling registration from list updates calendar state and removes registered indicator", async ({
    page,
  }) => {
    const activeReg = {
      _id: "reg_future_1",
      eventId: SAMPLE_FUTURE_EVENT,
      status: "registered",
      attended: false,
    };

    let currentRegs = [activeReg];

    await installApiMocks(page, {
      user: USERS.student,
      calendarEvents: (month) => (month === "2026-12" ? [SAMPLE_FUTURE_EVENT] : []),
      registrations: () => currentRegs,
      onCancel: async (route, req, eventId) => {
        currentRegs = [{ ...activeReg, status: "cancelled" }];
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            success: true,
            data: { registration: { _id: "reg_future_1", eventId, status: "cancelled" } },
          }),
        });
      },
    });
    await seedSession(page, { user: USERS.student });

    await page.goto("/student?month=2026-12");
    const myRegs = page.getByTestId("section-my-registrations");
    await expect(myRegs).toBeVisible();

    // Calendar initially shows 1 registered event by you
    await expect(page.getByText(/1 registered by you/i)).toBeVisible();

    // Cancel registration from list
    await myRegs.getByRole("button", { name: "Cancel" }).click();
    const dialog = page.getByRole("alertdialog");
    await dialog.getByRole("button", { name: "Confirm Cancel" }).click();
    await expect(dialog).not.toBeVisible();

    // Calendar header immediately updates and drops the registered count
    await expect(page.getByText(/registered by you/i)).not.toBeVisible();
  });

  test("8. Visual Screenshots: Limit Alert & Cancel Dialog in light and dark themes (desktop & mobile)", async ({
    browser,
  }) => {
    const viewports = [
      { label: "desktop", size: { width: 1440, height: 900 } },
      { label: "mobile", size: { width: 390, height: 844 } },
    ];

    for (const theme of ["light", "dark"]) {
      for (const vp of viewports) {
        // Screenshot 1: Limit Alert in EventDetailsModal
        {
          const context = await browser.newContext({
            viewport: vp.size,
            colorScheme: theme,
          });
          const page = await context.newPage();
          await installApiMocks(page, {
            user: USERS.student,
            publicEvents: [SAMPLE_FUTURE_EVENT],
            registerLimitReached: true,
          });
          await seedSession(page, { user: USERS.student, theme });

          await page.goto("/");
          await page.getByRole("button", { name: "View details →" }).first().click();

          const dialog = page.getByRole("dialog");
          await expect(dialog).toBeVisible();
          await expect(page.locator("html")).toHaveAttribute("data-theme", theme);

          const registerBtn = dialog.getByRole("button", { name: "Register as Participant" });
          await registerBtn.click();
          await expect(dialog.getByText(/You already have 10 active upcoming registrations/i)).toBeVisible();

          await page.screenshot({
            path: `${SCREENSHOT_DIR}/sec2b_limit_reached_${vp.label}_${theme}.png`,
            fullPage: false,
          });
          await context.close();
        }

        // Screenshot 2: Cancel Confirm Dialog
        {
          const activeReg = {
            _id: "reg_future_1",
            eventId: SAMPLE_FUTURE_EVENT,
            status: "registered",
            attended: false,
          };
          const context = await browser.newContext({
            viewport: vp.size,
            colorScheme: theme,
          });
          const page = await context.newPage();
          await installApiMocks(page, {
            user: USERS.student,
            registrations: [activeReg],
          });
          await seedSession(page, { user: USERS.student, theme });

          await page.goto("/student");
          await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
          await page.getByRole("button", { name: "Cancel" }).click();

          const dialog = page.getByRole("alertdialog");
          await expect(dialog).toBeVisible();

          await page.screenshot({
            path: `${SCREENSHOT_DIR}/sec2b_cancel_dialog_${vp.label}_${theme}.png`,
            fullPage: false,
          });
          await context.close();
        }
      }
    }
  });
});
