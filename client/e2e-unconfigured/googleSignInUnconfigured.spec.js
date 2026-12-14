import { test, expect } from "@playwright/test";
import { installApiMocks, seedSession } from "../e2e/support/mockApi.js";

test("Google sign-in unconfigured notice is accessible and fits at 360px", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await installApiMocks(page, { user: null });
  await seedSession(page, { user: null, theme: "light" });

  await page.goto("/login");

  const notice = page.getByTestId("google-signin-unconfigured");
  await expect(notice).toHaveAttribute("role", "status");
  await expect(notice).toContainText("Google sign-in isn’t configured for this build.");
  await expect(notice.locator("svg")).toBeVisible();

  const widths = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    document: document.documentElement.scrollWidth,
    notice: document.querySelector('[data-testid="google-signin-unconfigured"]').getBoundingClientRect().width,
  }));
  expect(widths.document).toBeLessThanOrEqual(widths.viewport);
  expect(widths.notice).toBeLessThanOrEqual(widths.viewport);
});
