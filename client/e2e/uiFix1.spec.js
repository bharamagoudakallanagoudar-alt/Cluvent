import { test, expect } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { installApiMocks, seedSession } from "./support/mockApi.js";

const OUT_DIR = "docs/screenshots/uifix1";

test.describe("UI-FIX-1 Intro, Sticky Navbar & Club Lead Reset Return", () => {
  test("intro has no Skip button, ignores Escape, auto-finishes once per session, and respects reduced motion", async ({
    browser,
  }) => {
    const ctx = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      reducedMotion: "no-preference",
    });
    const page = await ctx.newPage();
    await installApiMocks(page, {});

    await page.goto("/");
    const intro = page.locator("#intro");
    await expect(intro).toBeVisible();
    await expect(page.locator("#skip")).toHaveCount(0);
    await expect(page.getByRole("button", { name: /^Skip$/i })).toHaveCount(0);

    // Pressing Escape must NOT dismiss early
    await page.keyboard.press("Escape");
    await expect(intro).toBeVisible();

    // Auto-finishes (~2.2s + 480ms fade) and sets once-per-session flag
    await expect(intro).toHaveCount(0, { timeout: 5000 });
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const storedFlag = await page.evaluate(() => sessionStorage.getItem("cv-intro"));
    expect(storedFlag).toBe("1");

    // Returning in same session skips intro immediately
    await page.reload();
    await expect(intro).toHaveCount(0);
    await ctx.close();

    // prefers-reduced-motion: reduce bypasses intro completely
    const reducedCtx = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      reducedMotion: "reduce",
    });
    const reducedPage = await reducedCtx.newPage();
    await installApiMocks(reducedPage, {});
    await reducedPage.goto("/");
    await expect(reducedPage.locator("#intro")).toHaveCount(0);
    await reducedCtx.close();
  });

  test("navbar switches cleanly at xl (1280px) with single-line items and remains sticky on scroll", async ({
    browser,
  }) => {
    // 1280px: Desktop horizontal nav visible, zero link wrapping, sticky on scroll
    const ctx1280 = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const p1280 = await ctx1280.newPage();
    await installApiMocks(p1280, {});
    await seedSession(p1280, { user: null, theme: "light" });
    await p1280.goto("/");

    const navButtons = p1280.locator("header nav button");
    await expect(navButtons).toHaveCount(5);
    await expect(navButtons.first()).toBeVisible();
    await expect(p1280.getByRole("button", { name: "Toggle navigation menu" })).toBeHidden();

    const heights = await navButtons.evaluateAll((els) =>
      els.map((el) => Math.round(el.getBoundingClientRect().height))
    );
    expect(heights.every((h) => h <= 34)).toBe(true);

    // Verify sticky top-0 navbar stays pinned at y === 0 after scrolling
    await p1280.evaluate(() => window.scrollTo(0, 600));
    const headerTop = await p1280
      .locator("header")
      .evaluate((el) => Math.round(el.getBoundingClientRect().top));
    expect(headerTop).toBe(0);
    await ctx1280.close();

    // 768px: Desktop nav hidden, mobile Log in remains visible beside the menu
    const ctx768 = await browser.newContext({ viewport: { width: 768, height: 800 } });
    const p768 = await ctx768.newPage();
    await installApiMocks(p768, {});
    await seedSession(p768, { user: null, theme: "light" });
    await p768.goto("/");

    await expect(p768.locator("header nav button").first()).toBeHidden();
    await expect(p768.getByRole("button", { name: "Log in" })).toBeVisible();
    const toggleBtn = p768.getByRole("button", { name: "Open navigation menu" });
    await expect(toggleBtn).toBeVisible();
    await toggleBtn.click();
    await expect(p768.getByRole("button", { name: "Events" }).last()).toBeVisible();
    await ctx768.close();
  });

  test("club lead forgot password link and reset return path to /club/login work cleanly", async ({
    page,
  }) => {
    await installApiMocks(page, {});
    await seedSession(page, { user: null, theme: "light" });

    await page.goto("/club/login");
    const forgotLink = page.getByRole("link", { name: "Forgot password?" });
    await expect(forgotLink).toBeVisible();
    await forgotLink.click();

    await expect(page).toHaveURL(/\/forgot-password\?portal=club$/);
    await expect(page.getByRole("link", { name: "Back to Club Lead Sign In" })).toHaveAttribute(
      "href",
      "/club/login"
    );

    await page.locator("#forgot-email").fill("lead@bmsce.ac.in");
    await page.getByRole("button", { name: /Send Reset Link/i }).click();
    await expect(
      page.getByText(/If an eligible account with that email exists/i)
    ).toBeVisible();

    // Simulate opening the reset link from email
    await page.goto("/reset-password#token=club-lead-reset-token");
    await expect(page).toHaveURL(/\/reset-password$/);
    await page.locator("#reset-password").fill("NewClubPass!2026");
    await page.locator("#reset-confirm-password").fill("NewClubPass!2026");
    await page.getByRole("button", { name: /Update Password/i }).click();
    await expect(page.getByText(/Password has been reset successfully/i)).toBeVisible();

    const clubLoginLink = page.getByRole("link", { name: "Club Lead Sign In" });
    await expect(clubLoginLink).toBeVisible();
    await clubLoginLink.click();
    await expect(page).toHaveURL(/\/club\/login$/);
  });

  test("capture navbar screenshots at 1024 and 768 in dark and light themes", async ({
    browser,
  }) => {
    mkdirSync(OUT_DIR, { recursive: true });

    for (const theme of ["light", "dark"]) {
      for (const width of [1024, 768]) {
        const ctx = await browser.newContext({
          viewport: { width, height: 720 },
          colorScheme: theme,
        });
        const page = await ctx.newPage();
        await installApiMocks(page, {});
        await seedSession(page, { user: null, theme });
        await page.goto("/");
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth
        );
        expect(overflow).toBe(false);

        await page.screenshot({ path: `${OUT_DIR}/navbar_${width}_${theme}.png` });
        await ctx.close();
      }
    }
  });
});
