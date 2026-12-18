import { test, expect } from "@playwright/test";
import { installApiMocks, mockGoogleSdk } from "./support/mockApi.js";

test("signup consent starts unchecked and policy links open the draft pages", async ({ page }) => {
  await installApiMocks(page);
  await page.goto("/signup?nointro");

  const consent = page.getByTestId("policy-consent-checkbox");
  await expect(consent).toBeVisible();
  await expect(consent).not.toBeChecked();
  await expect(consent).toHaveAttribute("required", "");
  await expect(page.getByText("I have read and agree to the")).toBeVisible();
  await page.getByLabel("Full Name").fill("Test Student");
  await page.getByLabel("College Email").fill("test.student@bmsce.ac.in");
  await page.getByLabel(/Password/).fill("password123");
  await page.getByRole("button", { name: "Complete Registration" }).click();
  expect(await consent.evaluate((checkbox) => checkbox.validity.valueMissing)).toBe(true);

  await page.getByRole("link", { name: "Privacy Policy" }).first().click();
  await expect(page).toHaveURL(/\/privacy$/);
  await expect(page.getByText("Draft, pending review", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Terms", exact: true }).first().click();
  await expect(page).toHaveURL(/\/terms$/);
  await expect(page.getByText("Draft, pending review", { exact: true })).toBeVisible();
});

test("club signup also requires consent", async ({ page }) => {
  await installApiMocks(page);
  await page.goto("/club/signup?nointro");
  await expect(page.getByLabel("Club name")).toBeVisible();
  await expect(page.locator("select")).toHaveCount(2);
  const consent = page.getByTestId("policy-consent-checkbox");
  await expect(consent).not.toBeChecked();
  await expect(consent).toHaveAttribute("required", "");
  await expect(page.getByRole("main").getByRole("link", { name: "Privacy Policy" })).toBeVisible();
  await expect(page.getByRole("main").getByRole("link", { name: "Terms", exact: true })).toBeVisible();
});

test("legal and signup pages do not overflow at mobile and tablet widths", async ({ page }) => {
  await installApiMocks(page);
  for (const path of ["/privacy", "/terms", "/signup", "/club/signup"]) {
    for (const width of [360, 600, 768, 1024, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`${path}?nointro`);
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
  }
});

test("first-time Google signup asks for consent and retries the same sign-in", async ({ page }) => {
  await installApiMocks(page, {
    user: null,
    googleConsentRequired: true,
    googleUser: {
      id: "google-student",
      name: "Google Student",
      email: "google.student@bmsce.ac.in",
      role: "student",
      profileComplete: true,
    },
  });
  await mockGoogleSdk(page);
  await page.goto("/signup?nointro");

  await page.getByTestId("mock-google-button").click();
  const prompt = page.getByTestId("google-consent-prompt");
  await expect(prompt).toBeVisible();
  const consent = prompt.getByTestId("policy-consent-checkbox");
  await expect(consent).not.toBeChecked();
  const retry = prompt.getByRole("button", { name: "Continue with consent" });
  await expect(retry).toBeDisabled();
  await consent.check();
  await retry.click();

  await expect(page).toHaveURL(/\/$/);
});
