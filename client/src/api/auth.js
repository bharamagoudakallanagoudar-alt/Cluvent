/**
 * client/src/api/auth.js
 *
 * Unauthenticated password-recovery endpoints.
 */
import { api } from "./client.js";

export function requestPasswordReset(email) {
  return api.post("/auth/forgot-password", { email }, { skipAuth: true });
}

export function confirmPasswordReset({ token, password }) {
  return api.post("/auth/reset-password", { token, password }, { skipAuth: true });
}
