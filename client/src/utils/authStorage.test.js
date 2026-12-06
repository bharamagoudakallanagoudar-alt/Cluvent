import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  LEGACY_TOKEN_KEY,
  PANEL_TOKEN_KEYS,
  TAB_ACTIVE_PANEL_KEY,
  clearLegacyAuthToken,
  clearTabActivePanel,
  getEffectiveToken,
  getTokenForPanel,
  removeTokenForPanel,
  removeTokenIfMatches,
  resolveEffectivePanel,
  resolvePanelFromPath,
  setTabActivePanel,
  setTokenForPanel,
} from "./authStorage.js";

function makeMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem(k) {
      return map.has(k) ? map.get(k) : null;
    },
    setItem(k, v) {
      map.set(k, String(v));
    },
    removeItem(k) {
      map.delete(k);
    },
  };
}

describe("authStorage", () => {
  it("maps every App.jsx route path to its exact panel or shared null", () => {
    assert.equal(resolvePanelFromPath("/admin"), "admin");
    assert.equal(resolvePanelFromPath("/admin/proctors"), "admin");
    assert.equal(resolvePanelFromPath("/admin/login"), "admin");

    assert.equal(resolvePanelFromPath("/club"), "club_lead");
    assert.equal(resolvePanelFromPath("/club/login"), "club_lead");
    assert.equal(resolvePanelFromPath("/club/signup"), "club_lead");
    assert.equal(resolvePanelFromPath("/club/events/123"), "club_lead");
    assert.equal(resolvePanelFromPath("/club/events/123/scan"), "club_lead");

    assert.equal(resolvePanelFromPath("/proctor"), "proctor");
    assert.equal(resolvePanelFromPath("/proctor/students/abc"), "proctor");

    assert.equal(resolvePanelFromPath("/student"), "student");
    assert.equal(resolvePanelFromPath("/student/calendar/2026-12-04"), "student");
    assert.equal(resolvePanelFromPath("/complete-profile"), "student");
    assert.equal(resolvePanelFromPath("/login"), "student");
    assert.equal(resolvePanelFromPath("/signup"), "student");

    assert.equal(resolvePanelFromPath("/"), null);
    assert.equal(resolvePanelFromPath("/forgot-password"), null);
    assert.equal(resolvePanelFromPath("/reset-password"), null);
    assert.equal(resolvePanelFromPath("/unknown-path"), null);
  });

  it("isolates tokens per panel so logins and logouts never overwrite or remove other panels", () => {
    const local = makeMemoryStorage();
    setTokenForPanel("student", "tok-stu", local);
    setTokenForPanel("club_lead", "tok-club", local);
    setTokenForPanel("admin", "tok-adm", local);
    setTokenForPanel("proctor", "tok-proc", local);

    assert.equal(getTokenForPanel("student", local), "tok-stu");
    assert.equal(getTokenForPanel("club_lead", local), "tok-club");
    assert.equal(getTokenForPanel("admin", local), "tok-adm");
    assert.equal(getTokenForPanel("proctor", local), "tok-proc");

    removeTokenForPanel("admin", local);
    assert.equal(getTokenForPanel("admin", local), null);
    assert.equal(getTokenForPanel("student", local), "tok-stu");
    assert.equal(getTokenForPanel("club_lead", local), "tok-club");
    assert.equal(getTokenForPanel("proctor", local), "tok-proc");
  });

  it("uses route panel when its token exists, isolates auth doors, and preserves same-tab cross-role guards", () => {
    const local = makeMemoryStorage({
      [PANEL_TOKEN_KEYS.student]: "tok-stu",
      [PANEL_TOKEN_KEYS.admin]: "tok-adm",
    });

    // Fresh tab on /admin uses admin token even if tab sessionStorage is empty
    const freshSession = makeMemoryStorage();
    assert.equal(resolveEffectivePanel("/admin", { local, session: freshSession }), "admin");

    // Auth doors never fall back to another role from sessionStorage
    const studentTab = makeMemoryStorage({ [TAB_ACTIVE_PANEL_KEY]: "student" });
    assert.equal(resolveEffectivePanel("/club/login", { local, session: studentTab }), "club_lead");

    // In the same tab where student is active and no proctor token exists, visiting /proctor keeps
    // "student" so ProtectedRoute blocks and redirects back to /student
    assert.equal(resolveEffectivePanel("/proctor", { local, session: studentTab }), "student");

    // Fresh tab with no proctor token and no student session resolves /proctor -> "proctor" (redirects to /login)
    assert.equal(resolveEffectivePanel("/proctor", { local, session: freshSession }), "proctor");
  });

  it("handles shared '/' via tab sessionStorage only if token exists, otherwise student only, never falling back to admin/club/proctor", () => {
    const local = makeMemoryStorage({
      [PANEL_TOKEN_KEYS.admin]: "tok-adm",
      [PANEL_TOKEN_KEYS.club_lead]: "tok-club",
      [PANEL_TOKEN_KEYS.proctor]: "tok-proc",
    });

    // Fresh tab on "/" with NO student token -> null (guest view), NOT admin/club/proctor
    const freshSession = makeMemoryStorage();
    assert.equal(resolveEffectivePanel("/", { local, session: freshSession }), null);

    // Tab that previously navigated from /club -> "/" keeps club_lead if club token is valid
    const clubTabSession = makeMemoryStorage({ [TAB_ACTIVE_PANEL_KEY]: "club_lead" });
    assert.equal(resolveEffectivePanel("/", { local, session: clubTabSession }), "club_lead");

    // If club logged out (no club token), tab falls back cleanly to null (no student token)
    local.removeItem(PANEL_TOKEN_KEYS.club_lead);
    assert.equal(resolveEffectivePanel("/", { local, session: clubTabSession }), null);

    // Fresh tab when student token exists -> student
    local.setItem(PANEL_TOKEN_KEYS.student, "tok-stu");
    assert.equal(resolveEffectivePanel("/", { local, session: freshSession }), "student");
    assert.deepEqual(getEffectiveToken("/forgot-password", null, { local, session: freshSession }), {
      panel: "student",
      token: "tok-stu",
    });
  });

  it("removeTokenIfMatches removes token ONLY if stored token matches the failed request token", () => {
    const local = makeMemoryStorage({
      [PANEL_TOKEN_KEYS.admin]: "newer-token",
    });

    assert.equal(removeTokenIfMatches("admin", "stale-old-token", local), false);
    assert.equal(getTokenForPanel("admin", local), "newer-token");

    assert.equal(removeTokenIfMatches("admin", "newer-token", local), true);
    assert.equal(getTokenForPanel("admin", local), null);
  });

  it("clearLegacyAuthToken removes legacy cluvent_token without migrating it", () => {
    const local = makeMemoryStorage({ [LEGACY_TOKEN_KEY]: "legacy-jwt" });
    clearLegacyAuthToken(local);
    assert.equal(local.getItem(LEGACY_TOKEN_KEY), null);
    assert.equal(getTokenForPanel("student", local), null);
  });

  it("setTabActivePanel and clearTabActivePanel manage per-tab sticky panel safely", () => {
    const sess = makeMemoryStorage();
    setTabActivePanel("proctor", sess);
    assert.equal(sess.getItem(TAB_ACTIVE_PANEL_KEY), "proctor");

    // Clearing another panel does not wipe proctor's tab marker
    clearTabActivePanel("student", sess);
    assert.equal(sess.getItem(TAB_ACTIVE_PANEL_KEY), "proctor");

    clearTabActivePanel("proctor", sess);
    assert.equal(sess.getItem(TAB_ACTIVE_PANEL_KEY), null);
  });
});
