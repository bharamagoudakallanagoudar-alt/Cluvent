import { test, expect } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { installApiMocks, seedSession } from "./support/mockApi.js";

const OUT_DIR = "docs/screenshots/forgot";

test.describe("Forgot Password & Reset Password Client Flows", () => {
  test("login doors show Forgot password link on /login and /club/login, never on /admin/login", async ({
    page,
  }) => {
    await installApiMocks(page, {});
    await seedSession(page, { user: null, theme: "light" });

    await page.goto("/login");
    await expect(page.getByRole("link", { name: "Forgot password?" })).toHaveAttribute(
      "href",
      "/forgot-password"
    );

    await page.goto("/club/login");
    await expect(page.getByRole("link", { name: "Forgot password?" })).toHaveAttribute(
      "href",
      "/forgot-password?portal=club"
    );

    await page.goto("/admin/login");
    await expect(page.getByRole("link", { name: /forgot password/i })).toHaveCount(0);
  });

  test("forgot-password shows neutral message, handles 429 rate limit, and disables while running", async ({
    page,
  }) => {
    let attempts = 0;
    await installApiMocks(page, {
      onForgotPassword: async ({ route, json }) => {
        attempts += 1;
        await new Promise((r) => setTimeout(r, 150));
        if (attempts >= 2) {
          return json(
            route,
            {
              success: false,
              message: "Too many password reset requests. Please try again later.",
            },
            429
          );
        }
        return json(route, {
          success: true,
          message:
            "If an eligible account with that email exists, a password reset link has been sent.",
        });
      },
    });
    await seedSession(page, { user: null, theme: "dark" });

    await page.goto("/forgot-password");
    await page.locator("#forgot-email").fill("student@bmsce.ac.in");

    const submitBtn = page.getByRole("button", { name: /Send Reset Link/i });
    await submitBtn.click();
    await expect(page.locator("#forgot-email")).toBeDisabled();
    await expect(
      page.getByText(/If an eligible account with that email exists/i)
    ).toBeVisible();

    // Trigger 429
    await page.getByRole("button", { name: /Send Reset Link/i }).click();
    await expect(
      page.getByText(/Too many password reset requests/i)
    ).toBeVisible();
  });

  test("reset-password strips #token from URL immediately, handles mismatch, expired token, and success without leaking token", async ({
    page,
  }) => {
    await installApiMocks(page, {});
    await seedSession(page, { user: null, theme: "light" });

    const validSecretToken = "SecretFragmentToken999";
    await page.goto(`/reset-password#token=${validSecretToken}`);

    // URL fragment must be cleared immediately and token never shown in DOM/localStorage
    await expect(page).toHaveURL(/\/reset-password$/);
    expect(page.url()).not.toContain(validSecretToken);
    const bodyText = await page.evaluate(() => document.body.innerText);
    expect(bodyText).not.toContain(validSecretToken);

    // Mismatch blocked on client
    await page.locator("#reset-password").fill("StrongPass!2026");
    await page.locator("#reset-confirm-password").fill("DifferentPass!2026");
    await page.getByRole("button", { name: /Update Password/i }).click();
    await expect(page.getByRole("alert").getByText("Passwords do not match.")).toBeVisible();

    // Valid submit succeeds and offers sign-in links (without setting auth token)
    await page.locator("#reset-confirm-password").fill("StrongPass!2026");
    await page.getByRole("button", { name: /Update Password/i }).click();
    await expect(page.getByText(/Password has been reset successfully/i)).toBeVisible();
    await expect(page.getByRole("link", { name: "Student Sign In" })).toHaveAttribute(
      "href",
      "/login"
    );
    await expect(page.getByRole("link", { name: "Club Lead Sign In" })).toHaveAttribute(
      "href",
      "/club/login"
    );
    const storedToken = await page.evaluate(() => localStorage.getItem("cluvent_token"));
    expect(storedToken).toBeNull();

    // Expired/invalid token shows error and "Request a New Reset Link"
    await page.goto("/reset-password#token=expired-or-used-token");
    await expect(page).toHaveURL(/\/reset-password$/);
    await page.locator("#reset-password").fill("StrongPass!2026");
    await page.locator("#reset-confirm-password").fill("StrongPass!2026");
    await page.getByRole("button", { name: /Update Password/i }).click();
    await expect(page.getByText("Invalid or expired password reset token.")).toBeVisible();
    await expect(page.getByRole("link", { name: "Request a New Reset Link" })).toHaveAttribute(
      "href",
      "/forgot-password"
    );
  });

  test("capture forgot/reset password screenshots (dark & light, desktop & mobile) without overflow", async ({
    browser,
  }) => {
    mkdirSync(OUT_DIR, { recursive: true });

    for (const theme of ["light", "dark"]) {
      for (const [label, viewport] of [
        ["desktop", { width: 1440, height: 900 }],
        ["mobile", { width: 390, height: 844 }],
      ]) {
        const ctx = await browser.newContext({ viewport, colorScheme: theme });
        const page = await ctx.newPage();
        await installApiMocks(page, {});
        await seedSession(page, { user: null, theme });

        await page.goto("/forgot-password");
        await expect(page.getByRole("heading", { name: "Forgot Password" })).toBeVisible();
        const fOverflow = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth
        );
        expect(fOverflow).toBe(false);
        await page.screenshot({
          path: `${OUT_DIR}/forgot_${label}_${theme}.png`,
          fullPage: true,
        });

        await page.goto("/reset-password#token=sample-screenshot-token");
        await expect(page.getByRole("heading", { name: "Set New Password" })).toBeVisible();
        const rOverflow = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth
        );
        expect(rOverflow).toBe(false);
        await page.screenshot({
          path: `${OUT_DIR}/reset_${label}_${theme}.png`,
          fullPage: true,
        });

        await ctx.close();
      }
    }
  });
});
