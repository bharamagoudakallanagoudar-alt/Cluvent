import { test, expect } from "@playwright/test";
import {
  installApiMocks,
  mockGoogleSdk,
  seedSession,
  USERS,
} from "./support/mockApi.js";

const PUBLIC_ROUTES = [
  "/",
  "/login",
  "/signup",
  "/club/login",
  "/club/signup",
  "/admin/login",
  "/forgot-password",
  "/reset-password",
];

const VIEWPORT_WIDTHS = [320, 360, 600, 700, 768, 900, 960, 1024, 1100, 1280, 1440, 1920];

function withNoIntro(path) {
  return `${path}${path.includes("?") ? "&" : "?"}nointro`;
}

async function getHorizontalOverflow(page) {
  return page.evaluate(() => {
    const viewportWidth = document.documentElement.clientWidth;
    const hiddenByAria = (element) => element.closest('[aria-hidden="true"]');
    const insideMarquee = (element) => element.closest('[data-testid="clubs-marquee"]');
    const insideHorizontalScroller = (element) => {
      let current = element;
      while (current && current !== document.body) {
        const overflowX = getComputedStyle(current).overflowX;
        if (overflowX === "auto" || overflowX === "scroll") return true;
        current = current.parentElement;
      }
      return false;
    };

    const offenders = [...document.body.querySelectorAll("*")]
      .filter((element) => {
        if (hiddenByAria(element) || insideMarquee(element) || insideHorizontalScroller(element)) return false;
        const style = getComputedStyle(element);
        if (style.display === "none" || style.visibility === "hidden") return false;
        const rect = element.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) return false;
        const extendsPastViewport = rect.left < -1 || rect.right > viewportWidth + 1;
        const overflowsOwnBox =
          element.scrollWidth > element.clientWidth + 1 &&
          style.overflowX !== "clip" &&
          style.overflowX !== "hidden";
        return extendsPastViewport || overflowsOwnBox;
      })
      .slice(0, 12)
      .map((element) => ({
        tag: element.tagName.toLowerCase(),
        text: (element.textContent || "").trim().replace(/\s+/g, " ").slice(0, 60),
        className: typeof element.className === "string" ? element.className : "",
        left: Math.round(element.getBoundingClientRect().left),
        right: Math.round(element.getBoundingClientRect().right),
        clientWidth: element.clientWidth,
        scrollWidth: element.scrollWidth,
      }));

    return {
      viewportWidth,
      documentWidth: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
      offenders,
    };
  });
}

test("public pages fit the requested mobile, tablet, and desktop widths", async ({ browser }) => {
  test.setTimeout(240000);
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  await installApiMocks(page);
  await mockGoogleSdk(page);

  for (const path of PUBLIC_ROUTES) {
    for (const width of VIEWPORT_WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(withNoIntro(path));
      await page.locator("body").waitFor({ state: "visible" });
      await page.evaluate(() => document.fonts.ready);

      const report = await getHorizontalOverflow(page);
      expect(report.documentWidth, `${path} at ${width}px: ${JSON.stringify(report)}`).toBeLessThanOrEqual(width + 1);
      expect(report.offenders, `${path} at ${width}px: ${JSON.stringify(report.offenders)}`).toEqual([]);
    }
  }

  await context.close();
});

test("Google sign-in button stays within its container at 360px", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await installApiMocks(page, { user: null });
  await mockGoogleSdk(page);
  await seedSession(page, { user: null });

  await page.goto("/login");
  await expect(page.getByTestId("mock-google-button")).toBeVisible();

  const widths = await page.evaluate(() => {
    const button = document.querySelector('[data-testid="google-signin-button"]');
    return {
      viewport: document.documentElement.clientWidth,
      document: document.documentElement.scrollWidth,
      container: button.clientWidth,
      renderedButton: window.__gsiRenderedWidth,
    };
  });

  expect(widths.document).toBeLessThanOrEqual(360);
  expect(widths.renderedButton).toBeLessThanOrEqual(widths.container);
});

test("mobile navbar keeps Log in visible and role dropdowns work by keyboard and touch", async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 360, height: 800 },
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();
  await installApiMocks(page);
  await mockGoogleSdk(page);
  await page.goto("/?nointro");

  const loginTrigger = page.getByRole("button", { name: "Log in", exact: true });
  await expect(loginTrigger).toBeVisible();
  await expect(loginTrigger).toHaveAttribute("aria-expanded", "false");
  const loginBox = await loginTrigger.boundingBox();
  expect(loginBox.height).toBeGreaterThanOrEqual(44);

  await loginTrigger.focus();
  await page.keyboard.press("ArrowDown");
  const studentLoginItem = page.getByRole("menuitem", { name: "Student", exact: true });
  await expect(studentLoginItem).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("menuitem", { name: "Club lead", exact: true })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(loginTrigger).toHaveAttribute("aria-expanded", "false");
  await expect(loginTrigger).toBeFocused();

  for (const [label, route] of [
    ["Student", "/login"],
    ["Club lead", "/club/login"],
    ["Admin", "/admin/login"],
  ]) {
    await page.goto("/?nointro");
    await page.getByRole("button", { name: "Log in", exact: true }).tap();
    await page.getByRole("menuitem", { name: label, exact: true }).tap();
    await expect.poll(() => new URL(page.url()).pathname).toBe(route);
  }

  for (const [label, route] of [
    ["Student", "/signup"],
    ["Club", "/club/signup"],
  ]) {
    await page.goto("/?nointro");
    await page.getByRole("button", { name: "Open navigation menu" }).tap();
    await page.getByRole("button", { name: "Sign up", exact: true }).tap();
    await page.getByRole("menuitem", { name: label, exact: true }).tap();
    await expect.poll(() => new URL(page.url()).pathname).toBe(route);
  }
});

test("navbar shows the existing activity-points total for students only", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  const student = { ...USERS.student, pointsTotal: 42 };
  await installApiMocks(page, { user: student });
  await mockGoogleSdk(page);
  await seedSession(page, { user: student, theme: "light" });

  await page.goto("/?nointro");
  await expect(page.locator('[data-testid="nav-points-total"]:visible')).toHaveCount(1);
  await expect(page.locator('[data-testid="nav-points-total"]:visible')).toHaveText("42");
  await expect(page.locator('[data-testid="nav-points"]:visible')).toHaveAttribute("aria-label", "42 activity points");

  await context.close();
});
