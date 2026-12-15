import { test, expect } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { installApiMocks, seedSession } from "./support/mockApi.js";

const OUT_DIR = "docs/screenshots/uipolish1";

test.describe("UI-POLISH-1 Landing Page Redesign", () => {
  test("stats strip renders real API counts immediately under reduced motion and dashes on API failure", async ({
    browser,
  }) => {
    // 1. Reduced motion: final numbers shown immediately
    const reducedCtx = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      reducedMotion: "reduce",
    });
    const reducedPage = await reducedCtx.newPage();
    await installApiMocks(reducedPage, {
      publicStats: {
        upcomingEvents: 11,
        clubs: 14,
        registrations: 320,
        certificatesIssued: 198,
      },
    });
    await seedSession(reducedPage, { user: null, theme: "light" });
    await reducedPage.goto("/");

    await expect(reducedPage.getByTestId("stat-tile-upcomingEvents")).toContainText("11");
    await expect(reducedPage.getByTestId("stat-tile-clubs")).toContainText("14");
    await expect(reducedPage.getByTestId("stat-tile-registrations")).toContainText("320");
    await expect(reducedPage.getByTestId("stat-tile-certificatesIssued")).toContainText("198");
    await expect(reducedPage.getByText(/Campus spotlight.*Sample/)).toBeVisible();
    await expect(reducedPage.getByRole("heading", { name: "Built to be fair under load" })).toBeVisible();
    await expect(reducedPage.getByText("Venue overlap check")).toBeVisible();
    await expect(reducedPage.getByText("One registration & atomic seats")).toBeVisible();
    await expect(reducedPage.getByText("Proctor-verified points")).toBeVisible();
    await reducedCtx.close();

    // 2. API failure: shows dashes, never invented numbers
    const errCtx = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      reducedMotion: "reduce",
    });
    const errPage = await errCtx.newPage();
    await installApiMocks(errPage, { publicStatsError: true });
    await seedSession(errPage, { user: null, theme: "dark" });
    await errPage.goto("/");

    for (const key of ["upcomingEvents", "clubs", "registrations", "certificatesIssued"]) {
      await expect(errPage.getByTestId(`stat-tile-${key}`)).toContainText("—");
    }
    await errCtx.close();
  });

  test("events section shows friendly empty state instead of sample fallback when zero events exist", async ({
    browser,
  }) => {
    const ctx = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      reducedMotion: "reduce",
    });
    const page = await ctx.newPage();
    await installApiMocks(page, { publicEvents: [] });
    await seedSession(page, { user: null, theme: "light" });
    await page.goto("/");

    await expect(page.getByText("Sample events")).toHaveCount(0);
    await expect(page.getByTestId("events-empty-state")).toContainText(
      "No upcoming campus events right now"
    );
    await ctx.close();
  });

  test("event API failure shows a retryable error and never substitutes sample events", async ({ page }) => {
    const state = await installApiMocks(page, {
      publicEvents: [
        {
          id: "recovered-event",
          title: "Recovery Workshop",
          category: "Technical",
          startTime: "2026-12-20T09:00:00.000Z",
          endTime: "2026-12-20T10:00:00.000Z",
          capacity: 40,
          seatsLeft: 40,
          clubName: "Protocol Club",
          venueName: "Seminar Hall",
        },
      ],
      // React StrictMode can issue a second mount request before a manual retry.
      publicEventsError: ({ requestCount }) => requestCount <= 2,
    });
    await seedSession(page, { user: null, theme: "light" });
    await page.goto("/");

    await expect(page.getByText("Unable to load events")).toBeVisible();
    await expect(page.getByRole("button", { name: "Retry", exact: true })).toBeVisible();
    await expect(page.getByText("Sample events", { exact: true })).toHaveCount(0);
    await expect(
      page.locator("#events").getByText(/Hack Night 2026|Git and GitHub for Beginners/)
    ).toHaveCount(0);

    await page.getByRole("button", { name: "Retry", exact: true }).click();
    await expect(
      page.getByTestId("event-month-groups").getByRole("heading", { name: "Recovery Workshop" })
    ).toBeVisible();
    expect(state.publicEventsRequests).toBeGreaterThanOrEqual(3);
    await expect(page.getByText("Sample events", { exact: true })).toHaveCount(0);
  });

  test("clubs section uses static grid under 4 clubs, marquee at >= 4 clubs with pause controls and zero lead PII", async ({
    browser,
  }) => {
    // < 4 clubs -> static grid
    const smallCtx = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      reducedMotion: "no-preference",
    });
    const smallPage = await smallCtx.newPage();
    await installApiMocks(smallPage, {
      publicClubs: [
        { id: "c1", name: "ACM Chapter", logo: "", description: "Algorithms and systems." },
        { id: "c2", name: "IEEE BMSCE", logo: "", description: "Hardware engineering." },
        { id: "c3", name: "Ninaad Club", logo: "", description: "Campus music and concerts." },
      ],
    });
    await seedSession(smallPage, { user: null, theme: "light" });
    await smallPage.goto("/");

    await expect(smallPage.getByTestId("clubs-static-grid")).toBeVisible();
    await expect(smallPage.getByTestId("clubs-marquee")).toHaveCount(0);
    await expect(smallPage.locator("#clubs")).not.toContainText("Lead:");
    await smallCtx.close();

    // >= 4 clubs -> marquee with aria-hidden duplicate, pause button, and reduced-motion static fallback
    const marqueeCtx = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      reducedMotion: "no-preference",
    });
    const marqueePage = await marqueeCtx.newPage();
    await installApiMocks(marqueePage, {});
    await seedSession(marqueePage, { user: null, theme: "dark" });
    await marqueePage.goto("/");

    const marquee = marqueePage.getByTestId("clubs-marquee");
    const track = marqueePage.getByTestId("clubs-marquee-track");
    await expect(marquee).toBeVisible();
    await expect(track.locator('[data-marquee-duplicate="true"][aria-hidden="true"]')).toHaveCount(5);
    await expect(marqueePage.locator("#clubs")).not.toContainText("Lead:");

    const pauseBtn = marqueePage.getByRole("button", { name: "Pause marquee" });
    await pauseBtn.click();
    await expect(track).toHaveAttribute("data-paused", "true");
    await expect(marqueePage.getByRole("button", { name: "Play marquee" })).toBeVisible();

    const playState = await track.evaluate((el) => getComputedStyle(el).animationPlayState);
    expect(playState).toBe("paused");
    await marqueeCtx.close();

    // Reduced motion stops marquee animation cleanly and hides duplicate cards
    const reducedCtx = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      reducedMotion: "reduce",
    });
    const reducedPage = await reducedCtx.newPage();
    await installApiMocks(reducedPage, {});
    await seedSession(reducedPage, { user: null, theme: "light" });
    await reducedPage.goto("/");

    const reducedTrack = reducedPage.getByTestId("clubs-marquee-track");
    const animName = await reducedTrack.evaluate((el) => getComputedStyle(el).animationName);
    expect(animName).toBe("none");
    await reducedCtx.close();
  });

  test("aligns cleanly with zero horizontal overflow at 1440, 1024, 768, and 390 and captures screenshots", async ({
    browser,
  }) => {
    mkdirSync(OUT_DIR, { recursive: true });

    const sampleEvent = {
      id: "ev-live-1",
      title: "Cloud Native & Systems Workshop",
      description: "Hands-on container orchestration session at BMSCE.",
      category: "Workshop",
      clubName: "ACM Student Chapter",
      venueName: "Dr. B.S. Narayan Memorial Hall",
      startTime: new Date(Date.now() + 2 * 24 * 3600 * 1000).toISOString(),
      endTime: new Date(Date.now() + 2 * 24 * 3600 * 1000 + 3 * 3600 * 1000).toISOString(),
      capacity: 120,
      seatsLeft: 42,
      activityPoints: 10,
      skillsTagged: ["Docker", "Kubernetes"],
    };

    const viewports = [
      { width: 1440, height: 900, theme: "light", shot: "after_home_desktop_light.png" },
      { width: 1440, height: 900, theme: "dark", shot: "after_home_desktop_dark.png" },
      { width: 1024, height: 768, theme: "light", shot: null },
      { width: 768, height: 1024, theme: "dark", shot: null },
      { width: 390, height: 844, theme: "light", shot: "after_home_mobile_light.png" },
      { width: 390, height: 844, theme: "dark", shot: "after_home_mobile_dark.png" },
    ];

    for (const vp of viewports) {
      const ctx = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        colorScheme: vp.theme,
        reducedMotion: "reduce",
      });
      const page = await ctx.newPage();
      await installApiMocks(page, {
        publicEvents: [sampleEvent],
      });
      await seedSession(page, { user: null, theme: vp.theme });
      await page.goto("/");

      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(page.getByTestId("stat-tile-upcomingEvents")).toContainText("6");
      await expect(
        page.getByTestId("event-month-groups").getByText("Cloud Native & Systems Workshop")
      ).toBeVisible();

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      expect(overflow).toBe(false);

      if (vp.shot) {
        await page.screenshot({ path: `${OUT_DIR}/${vp.shot}`, fullPage: true });
      }
      await ctx.close();
    }
  });
});
