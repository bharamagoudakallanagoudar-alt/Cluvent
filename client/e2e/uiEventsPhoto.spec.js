import { test, expect } from "@playwright/test";
import { Buffer } from "node:buffer";
import { installApiMocks, seedSession } from "./support/mockApi.js";

const EVENTS = [
  {
    id: "event-jan-late",
    title: "Campus Design Workshop",
    category: "Workshop",
    clubName: "Design Club",
    venueName: "Innovation Lab",
    startTime: "2027-01-18T05:30:00.000Z",
    endTime: "2027-01-18T08:30:00.000Z",
    capacity: 100,
    seatsLeft: 62,
    posterUrl: "https://photo.test/design-workshop.png",
  },
  {
    id: "event-jan-early",
    title: "Build Night",
    category: "Technical",
    clubName: "Protocol Club",
    venueName: "Seminar Hall",
    startTime: "2027-01-06T04:00:00.000Z",
    endTime: "2027-01-06T07:00:00.000Z",
    capacity: 60,
    seatsLeft: 60,
  },
  {
    id: "event-feb",
    title: "Cultural Showcase",
    category: "Cultural",
    clubName: "Ninaad",
    venueName: "Main Auditorium",
    startTime: "2027-02-02T04:30:00.000Z",
    endTime: "2027-02-02T07:30:00.000Z",
    capacity: null,
    seatsLeft: null,
  },
];

test("public event cards show photo details, month groups, and fit across widths", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });
  const page = await context.newPage();
  await page.route("https://photo.test/design-workshop.png", (route) =>
    route.fulfill({
      status: 200,
      contentType: "image/png",
      body: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/FOsAAAAASUVORK5CYII=", "base64"),
    })
  );
  await installApiMocks(page, { publicEvents: EVENTS });
  await seedSession(page, { user: null, theme: "light" });
  await page.goto("/");

  const eventsSection = page.locator("#events");
  await expect(eventsSection.locator("[data-testid='event-month-groups'] [data-testid='event-card']")).toHaveCount(3);

  const januaryGroup = page.locator("#events [aria-labelledby='events-month-2027-01']");
  const februaryGroup = page.locator("#events [aria-labelledby='events-month-2027-02']");
  await expect(januaryGroup).toContainText("2 events");
  await expect(februaryGroup).toContainText("1 event");
  await expect(januaryGroup.getByRole("heading", { name: "Build Night" })).toBeVisible();
  await expect(januaryGroup.getByRole("heading", { name: "Campus Design Workshop" })).toBeVisible();
  const poster = januaryGroup.getByRole("img", { name: "Campus Design Workshop event poster" });
  await expect(poster).toBeVisible();
  await expect(januaryGroup.getByText("62 of 100 seats left")).toBeVisible();
  await expect(eventsSection.getByText("No seat limit")).toBeVisible();
  await expect(eventsSection.getByTestId("trending-events")).toContainText("38 registered");

  const posterBox = await poster.boundingBox();
  expect(posterBox).not.toBeNull();
  expect(Math.abs(posterBox.width / posterBox.height - 4 / 3)).toBeLessThan(0.02);

  for (const width of [360, 600, 768, 960, 1024, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  await context.close();
});

test("public event empty state is clear and the weekend strip stays hidden when empty", async ({ page }) => {
  await installApiMocks(page, { publicEvents: [] });
  await seedSession(page, { user: null, theme: "light" });
  await page.goto("/");

  await expect(page.getByTestId("events-empty-state")).toContainText("No upcoming campus events right now");
  await expect(page.getByTestId("weekend-events")).toHaveCount(0);
  await expect(page.getByTestId("trending-empty-state")).toContainText("No events to rank yet");
  await expect(page.getByTestId("event-month-groups")).toHaveCount(0);
});

test("event detail labels unavailable questions honestly instead of showing examples", async ({ page }) => {
  await installApiMocks(page, { publicEvents: EVENTS });
  await seedSession(page, { user: null, theme: "light" });
  await page.goto("/");
  const eventCard = page.locator("#events [data-testid='event-month-groups'] [data-testid='event-card']").first();
  await eventCard.getByRole("button", { name: "View details" }).click();
  await expect(page.getByText("Event questions are not available yet.", { exact: true })).toBeVisible();
  await expect(page.getByText(/cross-branch and cross-year teams/i)).toHaveCount(0);
});
