/**
 * client/src/api/registrations.js
 * Thin API wrappers for the four registration-related endpoints.
 */
import { api } from "./client.js";

/** POST /api/events/:id/register — registers the authenticated student */
export const registerForEvent = (eventId) =>
  api.post(`/events/${eventId}/register`, {});

/** DELETE /api/events/:id/register — cancels an active registration */
export const cancelRegistration = (eventId) =>
  api.delete(`/events/${eventId}/register`);

/**
 * GET /api/events/:id/qr
 * Returns { qrToken, attended } for the student's own registration.
 * Cache-Control: no-store is set server-side.
 */
export const getEventQr = (eventId) =>
  api.get(`/events/${eventId}/qr`);

/**
 * GET /api/me/registrations
 * Returns paginated list of the student's registrations with populated event details.
 * @param {Object} params  Optional: { status, page, limit }
 */
export const getMyRegistrations = (params = {}) =>
  api.get(`/me/registrations?${new URLSearchParams(params)}`);
