/**
 * Panel-isolated auth storage helpers.
 *
 * Keeps student, club_lead, admin, and proctor sessions separate in localStorage
 * (for persistence across refreshes and new tabs) while tracking per-tab panel identity
 * in sessionStorage for shared routes such as "/".
 */

export const PANELS = Object.freeze(["student", "club_lead", "admin", "proctor"]);

export const PANEL_TOKEN_KEYS = Object.freeze({
  student: "cluvent_token_student",
  club_lead: "cluvent_token_club_lead",
  admin: "cluvent_token_admin",
  proctor: "cluvent_token_proctor",
});

export const TAB_ACTIVE_PANEL_KEY = "cluvent_active_panel";
export const LEGACY_TOKEN_KEY = "cluvent_token";

/**
 * Exhaustive route-to-panel map covering every route in App.jsx:
 * - /admin, /admin/proctors, /admin/login                     -> "admin"
 * - /club, /club/login, /club/signup, /club/events/...        -> "club_lead"
 * - /proctor, /proctor/students/:studentId                    -> "proctor"
 * - /student, /student/calendar/:date, /complete-profile,
 *   /login, /signup                                           -> "student"
 * - Shared/public paths ("/", "/forgot-password",
 *   "/reset-password", unmatched fallbacks)                   -> null
 */
export function resolvePanelFromPath(pathname = "/") {
  const path = typeof pathname === "string" && pathname ? pathname : "/";

  if (path === "/admin" || path.startsWith("/admin/")) {
    return "admin";
  }
  if (path === "/club" || path.startsWith("/club/")) {
    return "club_lead";
  }
  if (path === "/proctor" || path.startsWith("/proctor/")) {
    return "proctor";
  }
  if (
    path === "/student" ||
    path.startsWith("/student/") ||
    path === "/complete-profile" ||
    path === "/login" ||
    path === "/signup"
  ) {
    return "student";
  }
  return null;
}

export function isValidPanel(panel) {
  return Boolean(panel && Object.prototype.hasOwnProperty.call(PANEL_TOKEN_KEYS, panel));
}

export function clearLegacyAuthToken(storage = getLocalStorage()) {
  try {
    storage?.removeItem(LEGACY_TOKEN_KEY);
  } catch {
    // ignore storage access errors
  }
}

function getLocalStorage() {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}

function getSessionStorage() {
  try {
    return typeof window !== "undefined" ? window.sessionStorage : null;
  } catch {
    return null;
  }
}

export function getTokenForPanel(panel, storage = getLocalStorage()) {
  if (!isValidPanel(panel) || !storage) return null;
  try {
    return storage.getItem(PANEL_TOKEN_KEYS[panel]) || null;
  } catch {
    return null;
  }
}

export function setTokenForPanel(panel, token, storage = getLocalStorage()) {
  if (!isValidPanel(panel) || !token || !storage) return;
  try {
    storage.setItem(PANEL_TOKEN_KEYS[panel], token);
  } catch {
    // ignore storage write errors
  }
}

export function removeTokenForPanel(panel, storage = getLocalStorage()) {
  if (!isValidPanel(panel) || !storage) return;
  try {
    storage.removeItem(PANEL_TOKEN_KEYS[panel]);
  } catch {
    // ignore storage remove errors
  }
}

/**
 * Removes a panel's token ONLY if it still equals `expectedToken`.
 * Prevents a stale 401 response from wiping a newer login session.
 */
export function removeTokenIfMatches(panel, expectedToken, storage = getLocalStorage()) {
  if (!isValidPanel(panel) || !expectedToken || !storage) return false;
  try {
    const current = storage.getItem(PANEL_TOKEN_KEYS[panel]);
    if (current === expectedToken) {
      storage.removeItem(PANEL_TOKEN_KEYS[panel]);
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function getTabActivePanel(sess = getSessionStorage()) {
  if (!sess) return null;
  try {
    const raw = sess.getItem(TAB_ACTIVE_PANEL_KEY);
    return isValidPanel(raw) ? raw : null;
  } catch {
    return null;
  }
}

export function setTabActivePanel(panel, sess = getSessionStorage()) {
  if (!isValidPanel(panel) || !sess) return;
  try {
    sess.setItem(TAB_ACTIVE_PANEL_KEY, panel);
  } catch {
    // ignore sessionStorage errors
  }
}

export function clearTabActivePanel(panelToMatch = null, sess = getSessionStorage()) {
  if (!sess) return;
  try {
    if (panelToMatch) {
      if (sess.getItem(TAB_ACTIVE_PANEL_KEY) === panelToMatch) {
        sess.removeItem(TAB_ACTIVE_PANEL_KEY);
      }
    } else {
      sess.removeItem(TAB_ACTIVE_PANEL_KEY);
    }
  } catch {
    // ignore
  }
}

export function isAuthDoorPath(pathname = "/") {
  return (
    pathname === "/login" ||
    pathname === "/signup" ||
    pathname === "/club/login" ||
    pathname === "/club/signup" ||
    pathname === "/admin/login"
  );
}

/**
 * Determines which role panel applies on a route right now:
 * 1. Auth door routes (/login, /signup, /club/login, /club/signup, /admin/login)
 *    always resolve strictly to that door's panel (never inherit another panel from sessionStorage).
 * 2. Protected panel routes (/admin*, /club*, /proctor*, /student*, /complete-profile):
 *    - If that panel already has a stored token, use that route's panel.
 *    - Otherwise, if this specific tab already holds an active panel session in sessionStorage
 *      with a valid token, use that tab's panel so ProtectedRoute enforces role blocks consistently
 *      within the same tab (without borrowing other tabs' logins or firing after logout).
 *    - Otherwise return the route's own panel (unauthenticated -> redirects to that door's login).
 * 3. Shared routes ("/", "/forgot-password", "/reset-password", unmatched paths):
 *    - If this tab has a saved active panel in sessionStorage AND that panel has a stored token, use it.
 *    - Otherwise (a fresh tab opening "/"), use "student" ONLY if a student token exists.
 *    - Never falls back to admin, club_lead, or proctor on a fresh shared tab (guest view instead).
 */
export function resolveEffectivePanel(pathname, { local = getLocalStorage(), session = getSessionStorage() } = {}) {
  const routePanel = resolvePanelFromPath(pathname);

  if (routePanel) {
    if (isAuthDoorPath(pathname)) {
      return routePanel;
    }
    if (getTokenForPanel(routePanel, local)) {
      return routePanel;
    }
    const tabPanel = getTabActivePanel(session);
    if (tabPanel && getTokenForPanel(tabPanel, local)) {
      return tabPanel;
    }
    return routePanel;
  }

  const tabPanel = getTabActivePanel(session);
  if (tabPanel && getTokenForPanel(tabPanel, local)) {
    return tabPanel;
  }

  if (getTokenForPanel("student", local)) {
    return "student";
  }

  return null;
}

export function getEffectiveToken(pathname, explicitPanel = null, env = {}) {
  const local = env.local ?? getLocalStorage();
  const session = env.session ?? getSessionStorage();
  const panel = explicitPanel && isValidPanel(explicitPanel)
    ? explicitPanel
    : resolveEffectivePanel(pathname, { local, session });
  if (!panel) return { panel: null, token: null };
  return { panel, token: getTokenForPanel(panel, local) };
}
