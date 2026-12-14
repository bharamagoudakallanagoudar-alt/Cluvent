/**
 * client/src/api/club.js
 *
 * REST API wrappers for Club Lead dashboard, events CRUD, venue-clash bookings,
 * attendance, certificates, and activity points roster/confirmation.
 */
import { api } from "./client.js";

export function getClubSummary({ signal } = {}) {
  return api.get("/club/summary", { signal });
}

export function getClubEvents(
  { clubId, status, page = 1, limit = 10, includeArchived = true } = {},
  { signal } = {}
) {
  const params = new URLSearchParams();
  if (clubId) params.set("club", String(clubId));
  if (status && status !== "all") params.set("status", status);
  if (includeArchived) params.set("includeArchived", "true");
  params.set("page", String(page));
  params.set("limit", String(limit));
  return api.get(`/events?${params.toString()}`, { signal });
}

export function createClubEvent(payload) {
  return api.post("/events", payload);
}

export function updateClubEvent(eventId, payload) {
  return api.put(`/events/${encodeURIComponent(eventId)}`, payload);
}

export function cancelClubEvent(eventId) {
  return api.delete(`/events/${encodeURIComponent(eventId)}`);
}

export function checkEventConflict(payload, { signal } = {}) {
  return api.post("/events/check-conflict", payload, { signal });
}

export function getActiveVenues({ signal } = {}) {
  return api.get("/venues?active=true", { signal });
}

export function getActivityCategories({ signal } = {}) {
  return api.get("/activity-categories", { signal });
}

export function getVenueBookings({ month, venueId }, { signal } = {}) {
  const params = new URLSearchParams();
  params.set("month", month);
  if (venueId) params.set("venueId", venueId);
  return api.get(`/venues/bookings?${params.toString()}`, { signal });
}

export function getEventOverview(eventId, { signal } = {}) {
  return api.get(`/events/${encodeURIComponent(eventId)}/overview`, { signal });
}

export function getEventAttendance(eventId, { signal } = {}) {
  return api.get(`/events/${encodeURIComponent(eventId)}/attendance`, { signal });
}

export function getEventPointsRoster(eventId, { signal } = {}) {
  return api.get(`/events/${encodeURIComponent(eventId)}/points-roster`, { signal });
}

export function getEventVolunteerApplications(eventId, { signal } = {}) {
  return api.get(`/events/${encodeURIComponent(eventId)}/volunteer-applications`, { signal });
}

export function reviewVolunteerApplication(eventId, applicationId, decision) {
  return api.patch(
    `/events/${encodeURIComponent(eventId)}/volunteer-applications/${encodeURIComponent(applicationId)}/review`,
    { decision }
  );
}

export function updateVolunteerAttendance(eventId, applicationId, attendanceStatus, hoursWorked) {
  const payload = { attendanceStatus };
  if (attendanceStatus === "attended") payload.hoursWorked = hoursWorked;
  return api.patch(
    `/events/${encodeURIComponent(eventId)}/volunteer-applications/${encodeURIComponent(applicationId)}/attendance`,
    payload
  );
}

export function proposeVolunteerPoints(eventId, applicationId) {
  return api.post(
    `/events/${encodeURIComponent(eventId)}/volunteer-applications/${encodeURIComponent(applicationId)}/points`,
    {}
  );
}

export function updateEventPointsRoster(eventId, roster) {
  return api.put(`/events/${encodeURIComponent(eventId)}/points-roster`, { roster });
}

export function confirmEventPoints(eventId) {
  return api.post(`/events/${encodeURIComponent(eventId)}/points/confirm`, {});
}

export function issueEventCertificate(eventId, registrationId) {
  return api.post(`/events/${encodeURIComponent(eventId)}/certificates/issue`, {
    registrationId,
  });
}

export function scanAttendance({ eventId, qrToken }) {
  return api.post("/attendance/scan", { eventId, qrToken });
}
