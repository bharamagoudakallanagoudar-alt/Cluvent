import { test, expect } from "@playwright/test";
import { mkdirSync } from "node:fs";
import process from "node:process";
import { USERS, installApiMocks, seedSession } from "./support/mockApi.js";

const OUT_DIR = "docs/screenshots/t19b1";

test("AsyncState skeleton and VerificationBadge render cleanly in dark and light themes", async ({
  browser,
}) => {
  const phase = process.env.CAPTURE_PHASE || "";
  if (phase) {
    mkdirSync(OUT_DIR, { recursive: true });
  }

  for (const theme of ["light", "dark"]) {
    // 1. Capture Loading Skeleton (ListSkeleton & StatCard Skeleton) on /proctor
    {
      const context = await browser.newContext({
        viewport: { width: 1280, height: 800 },
        colorScheme: theme,
      });
      const page = await context.newPage();
      await installApiMocks(page, { user: USERS.proctor });
      await page.route("**/api/proctor/students*", async (route) => {
        await new Promise((r) => setTimeout(r, 3000));
        await route.fallback();
      });
      await seedSession(page, { user: USERS.proctor, theme });

      await page.goto("/proctor");
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      const skeletonList = page.getByRole("status", { name: "Loading" });
      await expect(skeletonList).toBeVisible();

      if (phase) {
        await page.screenshot({
          path: `${OUT_DIR}/${phase}_skeleton_${theme}.png`,
          fullPage: false,
        });
      }
      await context.close();
    }

    // 2. Capture VerificationBadge chips on /admin/proctors (Active, Suspended, Neutral) & /proctor
    {
      const context = await browser.newContext({
        viewport: { width: 1280, height: 800 },
        colorScheme: theme,
      });
      const page = await context.newPage();
      await installApiMocks(page, { user: USERS.proctor });
      await seedSession(page, { user: USERS.proctor, theme });

      await page.goto("/proctor");
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      await expect(page.locator("span", { hasText: "Needs correction" }).first()).toBeVisible();
      await expect(page.locator("span", { hasText: "Verified" }).first()).toBeVisible();

      if (phase) {
        await page.screenshot({
          path: `${OUT_DIR}/${phase}_badge_${theme}.png`,
          fullPage: false,
        });
      }
      await context.close();
    }
  }
});
