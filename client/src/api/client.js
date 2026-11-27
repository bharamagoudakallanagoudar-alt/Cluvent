// Normalize VITE_API_URL so callers never get double-slashes or a missing /api:
//   "https://api.example.com"      → "https://api.example.com/api"
//   "https://api.example.com/api"  → "https://api.example.com/api"
//   "https://api.example.com/api/" → "https://api.example.com/api"
//   (unset)                        → "/api"  (Vite dev proxy handles it)
function resolveBaseUrl(raw) {
  if (!raw) return "/api";
  const withoutTrailing = raw.replace(/\/+$/, "");
  if (withoutTrailing.endsWith("/api")) return withoutTrailing;
  return `${withoutTrailing}/api`;
}
const BASE_URL = resolveBaseUrl(import.meta.env.VITE_API_URL);

let onUnauthorizedHandler = null;

export function setUnauthorizedHandler(handler) {
  onUnauthorizedHandler = handler;
}

export async function apiRequest(endpoint, options = {}) {
  const token = localStorage.getItem("cluvent_token");
  const headers = {
    ...(options.headers || {}),
  };

  // Only send Content-Type header on requests with a body (never on GET)
  if (options.body) {
    headers["Content-Type"] = "application/json";
  }

  // Omit Authorization header if skipAuth is explicitly set
  if (token && !options.skipAuth) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const url = endpoint.startsWith("http")
    ? endpoint
    : `${BASE_URL}${endpoint.startsWith("/") ? "" : "/"}${endpoint}`;

  const config = {
    ...options,
    headers,
  };

  if (options.body && typeof options.body === "object") {
    config.body = JSON.stringify(options.body);
  }

  const res = await fetch(url, config);

  // Parse JSON safely
  let data;
  const contentType = res.headers.get("content-type");
  if (contentType && contentType.includes("application/json")) {
    data = await res.json();
  } else {
    const text = await res.text();
    data = { success: res.ok, message: text };
  }

  if (!res.ok) {
    if (res.status === 401) {
      localStorage.removeItem("cluvent_token");
      if (typeof onUnauthorizedHandler === "function") {
        onUnauthorizedHandler();
      }
    }

    const error = new Error(data.message || `Request failed with status ${res.status}`);
    error.status = res.status;
    error.data = data;

    const retryAfter = res.headers.get("Retry-After") || res.headers.get("retry-after");
    if (retryAfter) {
      error.retryAfter = retryAfter;
    }

    throw error;
  }

  return data;
}

export const api = {
  get: (endpoint, options) => apiRequest(endpoint, { ...options, method: "GET" }),
  post: (endpoint, body, options) => apiRequest(endpoint, { ...options, method: "POST", body }),
  patch: (endpoint, body, options) => apiRequest(endpoint, { ...options, method: "PATCH", body }),
  put: (endpoint, body, options) => apiRequest(endpoint, { ...options, method: "PUT", body }),
  delete: (endpoint, options) => apiRequest(endpoint, { ...options, method: "DELETE" }),
};
