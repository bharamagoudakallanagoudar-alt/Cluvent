/**
 * client/src/api/admin.js
 *
 * REST API wrappers for Admin Dashboard (T19b-2-lite):
 * - Summary KPIs
 * - Event approval queue & approve/reject actions
 * - Pending club leads, club directory, approve/reject/suspend club leads
 * - Active venues for Admin VenueClashCalendar filter
 */
import { api } from "./client.js";

export function getAdminSummary({ signal } = {}) {
  return api.get("/admin/summary", { signal });
}

export function getAdminEventsQueue(
  { status = "pending", page = 1, limit = 10 } = {},
  { signal } = {}
) {
  const params = new URLSearchParams();
  if (status) params.set("status", status);
  params.set("page", String(page));
  params.set("limit", String(limit));
  return api.get(`/admin/pending?${params.toString()}`, { signal });
}

export function approveAdminEvent(eventId) {
  return api.post(`/admin/events/${encodeURIComponent(eventId)}/approve`, {});
}

export function rejectAdminEvent(eventId, reason) {
  return api.post(`/admin/events/${encodeURIComponent(eventId)}/reject`, { reason });
}

export function getPendingClubLeads({ signal } = {}) {
  return api.get("/admin/club-leads/pending", { signal });
}

export function getAdminClubs({ signal } = {}) {
  return api.get("/admin/clubs", { signal });
}

export function approveClubLead(leadId, clubId) {
  return api.post(`/admin/club-leads/${encodeURIComponent(leadId)}/approve`, { clubId });
}

export function rejectClubLead(leadId, reason) {
  return api.post(`/admin/club-leads/${encodeURIComponent(leadId)}/reject`, { reason });
}

export function suspendClubLead(leadId) {
  return api.post(`/admin/club-leads/${encodeURIComponent(leadId)}/suspend`, {});
}

export function getAdminVenues({ signal } = {}) {
  return api.get("/venues", { signal });
}

export function createAdminVenue(payload) { return api.post("/venues", payload); }
export function updateAdminVenue(id, payload) { return api.put(`/venues/${encodeURIComponent(id)}`, payload); }
export function deactivateAdminVenue(id) { return api.delete(`/venues/${encodeURIComponent(id)}`); }
export function getAdminActivityCategories({ signal } = {}) { return api.get("/admin/activity-categories", { signal }); }
export function createAdminActivityCategory(payload) { return api.post("/admin/activity-categories", payload); }
export function updateAdminActivityCategory(id, payload) { return api.put(`/admin/activity-categories/${encodeURIComponent(id)}`, payload); }
