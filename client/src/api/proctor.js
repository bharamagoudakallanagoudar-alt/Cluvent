import { api } from "./client.js";

function buildQuery(params = {}) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") {
      query.set(key, String(value));
    }
  }
  const serialized = query.toString();
  return serialized ? `?${serialized}` : "";
}

export function getProctorSummary({ threshold, signal } = {}) {
  return api.get(`/proctor/summary${buildQuery({ threshold })}`, { signal });
}

export function getProctorStudents(params = {}, { signal } = {}) {
  return api.get(`/proctor/students${buildQuery(params)}`, { signal });
}

export function getProctorStudent(studentId, { signal } = {}) {
  return api.get(`/proctor/students/${encodeURIComponent(studentId)}`, { signal });
}

export function verifyStudentProfile(studentId, payload) {
  return api.patch(`/proctor/students/${encodeURIComponent(studentId)}/profile-verification`, payload);
}

export function verifyPointsLedger(ledgerId, payload) {
  return api.patch(`/proctor/points/${encodeURIComponent(ledgerId)}/verification`, payload);
}
