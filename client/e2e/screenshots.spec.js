import { test, expect } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { USERS, installApiMocks, seedSession } from "./support/mockApi.js";

const OUT_DIR = "docs/screenshots/t22b";

const SURFACES = [
  {
    slug: "proctor-dashboard",
    user: USERS.proctor,
    path: "/proctor",
    ready: async (page) => {
      await expect(page.getByRole("heading", { name: "Proctor Dashboard" })).toBeVisible();
      await expect(page.getByText("Page 1 of 2")).toBeVisible();
    },
  },
  {
    slug: "proctor-student-detail",
    user: USERS.proctor,
    path: "/proctor/students/student1",
    ready: async (page) => {
      await expect(page.getByRole("heading", { name: "Points ledger" })).toBeVisible();
      await expect(page.getByRole("heading", { name: "Ananya Sharma" })).toBeVisible();
    },
  },
  {
    slug: "admin-proctors",
    user: USERS.admin,
    path: "/admin/proctors",
    ready: async (page) => {
      await expect(page.getByRole("heading", { name: "Proctors" })).toBeVisible();
      await expect(page.getByText("3 total")).toBeVisible();
    },
  },
  {
    slug: "student-dashboard",
    user: USERS.student,
    path: "/student",
    ready: async (page) => {
      await expect(page.getByTestId("profile-verification-chip")).toBeVisible();
      await expect(page.getByTestId("section-your-trail")).toContainText("Rejected by Proctor");
    },
  },
];

const VIEWPORTS = [
  { label: "desktop", size: { width: 1440, height: 1000 } },
  { label: "mobile", size: { width: 390, height: 844 } },
];

test("capture dark/light desktop/mobile screenshots for all T22b surfaces", async ({ browser }) => {
  test.setTimeout(240000);
  mkdirSync(OUT_DIR, { recursive: true });

  for (const surface of SURFACES) {
    for (const theme of ["dark", "light"]) {
      for (const viewport of VIEWPORTS) {
        const context = await browser.newContext({
          viewport: viewport.size,
          colorScheme: theme,
        });
        const page = await context.newPage();
        await installApiMocks(page, { user: surface.user });
        await seedSession(page, { user: surface.user, theme });

        await page.goto(surface.path);
        await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
        await surface.ready(page);
        await page.evaluate(() => document.fonts.ready.then(() => true));

        await page.screenshot({
          path: `${OUT_DIR}/${surface.slug}-${theme}-${viewport.label}.png`,
          fullPage: true,
          animations: "disabled",
        });

        await context.close();
      }
    }
  }
});
