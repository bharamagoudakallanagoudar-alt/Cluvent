import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  extractResetTokenFromHash,
  evaluatePasswordPolicy,
  resolveForgotPortalTarget,
} from "./passwordResetHelpers.js";

describe("passwordResetHelpers", () => {
  test("extractResetTokenFromHash parses fragment token cleanly and rejects empty/missing", () => {
    assert.equal(extractResetTokenFromHash("#token=abcDEF_123-xyz"), "abcDEF_123-xyz");
    assert.equal(extractResetTokenFromHash("token=plainToken99"), "plainToken99");
    assert.equal(extractResetTokenFromHash("#foo=bar&token=t123"), "t123");
    assert.equal(extractResetTokenFromHash("#token=   "), null);
    assert.equal(extractResetTokenFromHash(""), null);
    assert.equal(extractResetTokenFromHash(null), null);
  });

  test("evaluatePasswordPolicy enforces 8..72 char range, match, and computes strength hints", () => {
    const short = evaluatePasswordPolicy("short", "short");
    assert.equal(short.valid, false);
    assert.equal(short.minLengthOk, false);

    const tooLong = evaluatePasswordPolicy("a".repeat(73), "a".repeat(73));
    assert.equal(tooLong.valid, false);
    assert.equal(tooLong.maxLengthOk, false);

    const mismatch = evaluatePasswordPolicy("StrongPass1!", "Different1!");
    assert.equal(mismatch.valid, false);
    assert.equal(mismatch.matches, false);
    assert.equal(mismatch.error, "Passwords do not match.");

    const okWeak = evaluatePasswordPolicy("abcdefgh", "abcdefgh");
    assert.equal(okWeak.valid, true);
    assert.equal(okWeak.strengthTone, "tone-warning");

    const strong = evaluatePasswordPolicy("CampusEvent!2026", "CampusEvent!2026");
    assert.equal(strong.valid, true);
    assert.equal(strong.strengthTone, "tone-success");
    assert.equal(strong.strengthLabel, "Strong password");
  });

  test("resolveForgotPortalTarget safely restricts return links to /login or /club/login", () => {
    assert.deepEqual(resolveForgotPortalTarget("?portal=club"), {
      portal: "club",
      loginPath: "/club/login",
      loginLabel: "Back to Club Lead Sign In",
    });
    assert.deepEqual(resolveForgotPortalTarget("?portal=admin"), {
      portal: "student",
      loginPath: "/login",
      loginLabel: "Back to Student Sign In",
    });
    assert.deepEqual(resolveForgotPortalTarget(""), {
      portal: "student",
      loginPath: "/login",
      loginLabel: "Back to Student Sign In",
    });
  });
});
