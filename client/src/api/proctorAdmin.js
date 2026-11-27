import { api } from "./client.js";

export function getProctors({ signal } = {}) {
  return api.get("/admin/proctors", { signal });
}

export function createProctor(payload) {
  return api.post("/admin/proctors", payload);
}

export function updateProctorAssignments(proctorId, assignments) {
  return api.put(`/admin/proctors/${encodeURIComponent(proctorId)}/assignments`, { assignments });
}

export function updateProctorStatus(proctorId, status) {
  return api.patch(`/admin/proctors/${encodeURIComponent(proctorId)}/status`, { status });
}
