import { createContext, useContext, useState, useEffect, useCallback } from "react";
import { api, setUnauthorizedHandler } from "../api/client.js";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => {
    try {
      return localStorage.getItem("cluvent_token") || null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(true);

  const logout = useCallback(() => {
    try {
      localStorage.removeItem("cluvent_token");
    } catch {
      // ignore
    }
    setToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(logout);
  }, [logout]);

  // Validate existing token on mount
  useEffect(() => {
    async function checkAuth() {
      if (!token) {
        setLoading(false);
        return;
      }

      try {
        const res = await api.get("/auth/me");
        if (res.success && res.data?.user) {
          setUser(res.data.user);
        } else {
          logout();
        }
      } catch {
        logout();
      } finally {
        setLoading(false);
      }
    }

    checkAuth();
  }, [token, logout]);

  /**
   * Unified login with strict wrong-door enforcement
   * expectedDoor: 'student' | 'club_lead' | 'admin'
   */
  const login = async ({ email, password, expectedDoor }) => {
    const res = await api.post("/auth/login", { email, password });

    if (!res.success || !res.data?.token || !res.data?.user) {
      throw new Error(res.message || "Login failed");
    }

    const authenticatedUser = res.data.user;
    const jwtToken = res.data.token;

    // Door vs Role validation
    if (expectedDoor === "admin") {
      if (authenticatedUser.role !== "admin") {
        // Must never reveal that the admin page exists or accept other roles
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

    try {
      localStorage.setItem("cluvent_token", jwtToken);
    } catch {
      // ignore
    }

    setToken(jwtToken);
    setUser(authenticatedUser);
    return authenticatedUser;
  };

  /**
   * Register for Student or Club Lead. Never allows admin registration.
   */
  const register = async ({ name, email, password, role, branch, year, rollNo }) => {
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
    };

    const res = await api.post("/auth/register", payload);

    // If active (students), server returns token and user
    if (res.data?.token && res.data?.user) {
      try {
        localStorage.setItem("cluvent_token", res.data.token);
      } catch {
        // ignore
      }
      setToken(res.data.token);
      setUser(res.data.user);
    }

    return res.data;
  };

  /**
   * Google Sign-In with ID token
   */
  const loginWithGoogle = async (idToken) => {
    const res = await api.post("/auth/google", { idToken });

    if (!res.success || !res.data?.token || !res.data?.user) {
      throw new Error(res.message || "Google sign-in failed");
    }

    const authenticatedUser = res.data.user;
    const jwtToken = res.data.token;

    try {
      localStorage.setItem("cluvent_token", jwtToken);
    } catch {
      // ignore
    }

    setToken(jwtToken);
    setUser(authenticatedUser);
    return authenticatedUser;
  };

  /**
   * Complete student profile with USN, branch, year, section
   */
  const completeProfile = async ({ usn, branch, year, section }) => {
    const res = await api.post("/auth/complete-profile", {
      usn,
      branch,
      year: Number(year),
      section,
    });

    if (!res.success || !res.data?.user) {
      throw new Error(res.message || "Profile completion failed");
    }

    const updatedUser = res.data.user;
    setUser(updatedUser);
    return updatedUser;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        isAuthenticated: !!user,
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

