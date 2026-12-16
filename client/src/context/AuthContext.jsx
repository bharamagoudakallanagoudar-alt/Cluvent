import { createContext, useContext, useState, useEffect, useCallback, useRef } from "react";
import { useLocation } from "react-router-dom";
import { api, setUnauthorizedHandler } from "../api/client.js";
import {
  PANEL_TOKEN_KEYS,
  clearLegacyAuthToken,
  clearTabActivePanel,
  getTokenForPanel,
  removeTokenForPanel,
  removeTokenIfMatches,
  resolveEffectivePanel,
  resolvePanelFromPath,
  setTabActivePanel,
  setTokenForPanel,
  isAuthDoorPath,
} from "../utils/authStorage.js";

const AuthContext = createContext(null);

// Remove any pre-migration shared key cleanly on module init without migrating it.
clearLegacyAuthToken();

export function AuthProvider({ children }) {
  const { pathname } = useLocation();
  const routePanel = resolvePanelFromPath(pathname);
  const targetPanel = resolveEffectivePanel(pathname);

  const [authState, setAuthState] = useState(() => {
    const initialToken = targetPanel ? getTokenForPanel(targetPanel) : null;
    return {
      resolvedPanel: targetPanel,
      user: null,
      token: initialToken,
      loading: Boolean(targetPanel && initialToken),
    };
  });
  const [authTick, setAuthTick] = useState(0);

  const latestPanelRef = useRef(targetPanel);
  latestPanelRef.current = targetPanel;
  const authCheckIdRef = useRef(0);

  const logout = useCallback(() => {
    const activePanel = latestPanelRef.current;
    if (activePanel) {
      removeTokenForPanel(activePanel);
      clearTabActivePanel(activePanel);
    } else {
      clearTabActivePanel();
    }
    authCheckIdRef.current += 1;
    setAuthState({
      resolvedPanel: latestPanelRef.current,
      user: null,
      token: null,
      loading: false,
    });
  }, []);

  useEffect(() => {
    setUnauthorizedHandler((failedPanel) => {
      if (!failedPanel || failedPanel !== latestPanelRef.current) {
        return;
      }
      clearTabActivePanel(failedPanel);
      authCheckIdRef.current += 1;
      setAuthState((prev) => {
        if (prev.resolvedPanel !== failedPanel) return prev;
        return {
          resolvedPanel: failedPanel,
          user: null,
          token: null,
          loading: false,
        };
      });
    });
  }, []);

  // Re-sync only if another tab signs out or changes the SAME panel's token key
  useEffect(() => {
    const onStorage = (e) => {
      const current = latestPanelRef.current;
      if (!current || !e?.key) return;
      if (e.key === PANEL_TOKEN_KEYS[current]) {
        setAuthTick((t) => t + 1);
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  // Validate active panel's token whenever panel or authTick changes
  useEffect(() => {
    const checkId = ++authCheckIdRef.current;
    const capturedPanel = targetPanel;
    const capturedRoutePanel = routePanel;
    const capturedToken = capturedPanel ? getTokenForPanel(capturedPanel) : null;

    if (!capturedPanel || !capturedToken) {
      setAuthState({
        resolvedPanel: capturedPanel,
        user: null,
        token: null,
        loading: false,
      });
      return;
    }

    setAuthState((prev) => ({
      resolvedPanel: capturedPanel,
      user: prev.resolvedPanel === capturedPanel && prev.token === capturedToken ? prev.user : null,
      token: capturedToken,
      loading: true,
    }));

    async function checkAuth() {
      try {
        const res = await api.get("/auth/me", { panel: capturedPanel });

        // Discard stale response if route/panel switched or a newer login/logout replaced the token
        if (
          checkId !== authCheckIdRef.current ||
          capturedPanel !== latestPanelRef.current ||
          getTokenForPanel(capturedPanel) !== capturedToken
        ) {
          return;
        }

        const loadedUser = res.success ? res.data?.user : null;
        if (!loadedUser) {
          removeTokenIfMatches(capturedPanel, capturedToken);
          clearTabActivePanel(capturedPanel);
          setAuthState({
            resolvedPanel: capturedPanel,
            user: null,
            token: null,
            loading: false,
          });
          return;
        }

        // Strict panel-role check: never accept another role's token on a panel
        if (loadedUser.role !== capturedPanel) {
          removeTokenIfMatches(capturedPanel, capturedToken);
          clearTabActivePanel(capturedPanel);
          setAuthState({
            resolvedPanel: capturedPanel,
            user: null,
            token: null,
            loading: false,
          });
          return;
        }

        // Keep tab active panel sticky on shared routes when visiting that role's dashboard
        if (
          capturedRoutePanel &&
          !isAuthDoorPath(pathname) &&
          loadedUser.role === capturedRoutePanel
        ) {
          setTabActivePanel(loadedUser.role);
        }

        setAuthState({
          resolvedPanel: capturedPanel,
          user: loadedUser,
          token: capturedToken,
          loading: false,
        });
      } catch {
        if (
          checkId !== authCheckIdRef.current ||
          capturedPanel !== latestPanelRef.current ||
          getTokenForPanel(capturedPanel) !== capturedToken
        ) {
          return;
        }
        removeTokenIfMatches(capturedPanel, capturedToken);
        clearTabActivePanel(capturedPanel);
        setAuthState({
          resolvedPanel: capturedPanel,
          user: null,
          token: null,
          loading: false,
        });
      }
    }

    checkAuth();
  }, [targetPanel, routePanel, pathname, authTick]);

  /**
   * Unified login with strict wrong-door enforcement.
   * expectedDoor: 'student' | 'club_lead' | 'admin'
   */
  const login = async ({ email, password, expectedDoor }) => {
    const res = await api.post("/auth/login", { email, password }, { skipAuth: true });

    if (!res.success || !res.data?.token || !res.data?.user) {
      throw new Error(res.message || "Login failed");
    }

    const authenticatedUser = res.data.user;
    const jwtToken = res.data.token;

    if (expectedDoor === "admin") {
      if (authenticatedUser.role !== "admin") {
        throw new Error("Invalid credentials");
      }
    } else if (expectedDoor === "club_lead") {
      if (authenticatedUser.role !== "club_lead") {
        throw new Error("This login portal is for club leads only. Please use the student login.");
      }
    } else if (expectedDoor === "student") {
      if (authenticatedUser.role !== "student") {
        throw new Error("This login portal is for students only. Please use the club lead portal.");
      }
    }

    const rolePanel = authenticatedUser.role;
    setTokenForPanel(rolePanel, jwtToken);
    setTabActivePanel(rolePanel);
    authCheckIdRef.current += 1;
    setAuthState({
      resolvedPanel: rolePanel,
      user: authenticatedUser,
      token: jwtToken,
      loading: false,
    });
    return authenticatedUser;
  };

  /**
   * Register for Student or Club Lead. Never allows admin registration.
   */
  const register = async ({ name, email, password, role, branch, year, rollNo, consentAccepted }) => {
    if (role === "admin") {
      throw new Error("Admin accounts cannot be registered publicly.");
    }

    const payload = {
      name,
      email,
      password,
      role: role || "student",
      branch: branch || undefined,
      year: year ? Number(year) : undefined,
      rollNo: rollNo || undefined,
      consentAccepted: consentAccepted === true,
    };

    const res = await api.post("/auth/register", payload, { skipAuth: true });

    if (res.data?.token && res.data?.user) {
      const rolePanel = res.data.user.role;
      setTokenForPanel(rolePanel, res.data.token);
      setTabActivePanel(rolePanel);
      authCheckIdRef.current += 1;
      setAuthState({
        resolvedPanel: rolePanel,
        user: res.data.user,
        token: res.data.token,
        loading: false,
      });
    }

    return res.data;
  };

  /**
   * Google Sign-In with ID token (supports student and proctor via /login).
   */
  const loginWithGoogle = async (idToken, expectedDoor = "student", consentAccepted = false) => {
    const res = await api.post("/auth/google", { idToken, expectedDoor, consentAccepted }, { skipAuth: true });

    if (!res.success || !res.data?.token || !res.data?.user) {
      throw new Error(res.message || "Google sign-in failed");
    }

    const authenticatedUser = res.data.user;
    const jwtToken = res.data.token;
    const rolePanel = authenticatedUser.role;

    setTokenForPanel(rolePanel, jwtToken);
    setTabActivePanel(rolePanel);
    authCheckIdRef.current += 1;
    setAuthState({
      resolvedPanel: rolePanel,
      user: authenticatedUser,
      token: jwtToken,
      loading: false,
    });
    return authenticatedUser;
  };

  /**
   * Complete student profile with USN, branch, year, section.
   */
  const completeProfile = async ({ usn, branch, year, section }) => {
    const res = await api.post(
      "/auth/complete-profile",
      {
        usn,
        branch,
        year: Number(year),
        section,
      },
      { panel: "student" }
    );

    if (!res.success || !res.data?.user) {
      throw new Error(res.message || "Profile completion failed");
    }

    const updatedUser = res.data.user;
    setAuthState((prev) => ({
      ...prev,
      user: updatedUser,
    }));
    return updatedUser;
  };

  // Prevent exposing an old panel's user while switching panels inside the same tab
  const panelMismatch = authState.resolvedPanel !== targetPanel;
  const effectiveUser = panelMismatch ? null : authState.user;
  const effectiveToken = panelMismatch
    ? (targetPanel ? getTokenForPanel(targetPanel) : null)
    : authState.token;
  const effectiveLoading = authState.loading || panelMismatch;

  return (
    <AuthContext.Provider
      value={{
        user: effectiveUser,
        token: effectiveToken,
        loading: effectiveLoading,
        isAuthenticated: Boolean(effectiveUser),
        login,
        loginWithGoogle,
        completeProfile,
        register,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
