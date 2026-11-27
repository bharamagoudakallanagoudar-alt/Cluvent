/**
 * Pure validators for proctor verification and assignment forms.
 */

import { ALLOWED_BRANCHES, ALLOWED_SECTIONS } from "../constants/academic.js";

export const NOTE_MAX_LENGTH = 500;

export function validateNote(note, { required = false } = {}) {
  const value = typeof note === "string" ? note.trim() : "";
  if (required && !value) {
    return { valid: false, value: null, error: "A note is required." };
  }
  if (value.length > NOTE_MAX_LENGTH) {
    return {
      valid: false,
      value: null,
      error: `Notes must be ${NOTE_MAX_LENGTH} characters or fewer.`,
    };
  }
  return { valid: true, value: value || null, error: null };
}

export function validateProfileVerification({ status, note }) {
  if (!["verified", "needs_correction"].includes(status)) {
    return { valid: false, error: "Choose verified or needs correction." };
  }
  return validateNote(note, { required: status === "needs_correction" });
}

export function validatePointsVerification({ status, note }) {
  if (!["verified", "rejected"].includes(status)) {
    return { valid: false, error: "Choose verified or rejected." };
  }
  return validateNote(note, { required: status === "rejected" });
}

export function validateThreshold(value) {
  const number = Number(value);
  if (!Number.isInteger(number) || number < 1 || number > 100) {
    return { valid: false, value: 20, error: "Threshold must be a whole number from 1 to 100." };
  }
  return { valid: true, value: number, error: null };
}

export function normalizeAssignment(row = {}) {
  const branch = typeof row.branch === "string" ? row.branch.trim() : "";
  const batch = typeof row.batch === "string" ? row.batch.trim() : "";
  const sections = Array.isArray(row.sections)
    ? Array.from(
        new Set(
          row.sections
            .filter((section) => typeof section === "string")
            .map((section) => section.trim().toUpperCase())
            .filter(Boolean)
        )
      ).sort()
    : [];

  return { branch, batch, sections };
}

export function validateAssignment(row = {}) {
  const assignment = normalizeAssignment(row);
  if (!ALLOWED_BRANCHES.includes(assignment.branch)) {
    return { valid: false, assignment, error: "Choose a valid branch." };
  }
  if (!/^\d{2}$/.test(assignment.batch)) {
    return { valid: false, assignment, error: "Batch must be exactly two digits." };
  }
  if (assignment.sections.length === 0) {
    return { valid: false, assignment, error: "Select at least one section." };
  }
  if (assignment.sections.some((section) => !ALLOWED_SECTIONS.includes(section))) {
    return { valid: false, assignment, error: "Sections must be between A and H." };
  }
  return { valid: true, assignment, error: null };
}

export function validateAssignments(assignments) {
  if (!Array.isArray(assignments) || assignments.length === 0) {
    return { valid: false, assignments: [], error: "Add at least one assignment." };
  }

  const normalized = [];
  const seen = new Set();

  for (const row of assignments) {
    const result = validateAssignment(row);
    if (!result.valid) {
      return { valid: false, assignments: normalized, error: result.error };
    }
    const key = `${result.assignment.branch}|${result.assignment.batch}`;
    if (seen.has(key)) {
      return {
        valid: false,
        assignments: normalized,
        error: "Duplicate branch and batch rows are not allowed.",
      };
    }
    seen.add(key);
    normalized.push(result.assignment);
  }

  return { valid: true, assignments: normalized, error: null };
}

export function validateProctorForm({ name, email, assignments }) {
  const trimmedName = typeof name === "string" ? name.trim() : "";
  const trimmedEmail = typeof email === "string" ? email.trim().toLowerCase() : "";

  if (!trimmedName) {
    return { valid: false, error: "Name is required." };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
    return { valid: false, error: "Enter a valid college email address." };
  }

  const assignmentResult = validateAssignments(assignments);
  if (!assignmentResult.valid) {
    return { valid: false, error: assignmentResult.error };
  }

  return {
    valid: true,
    error: null,
    value: {
      name: trimmedName,
      email: trimmedEmail,
      assignments: assignmentResult.assignments,
    },
  };
}
