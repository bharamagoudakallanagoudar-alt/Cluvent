/**
 * server/src/constants/academic.js
 *
 * Canonical academic constants and validation helpers for BMSCE students.
 */

export const ALLOWED_BRANCHES = [
  "CSE",
  "ISE",
  "AIML",
  "ECE",
  "EEE",
  "MECH",
  "CIVIL",
  "Biotech",
  "OTHER",
];

export const ALLOWED_SECTIONS = ["A", "B", "C", "D", "E", "F", "G", "H"];

export const USN_REGEX = /^1BM\d{2}[A-Z]{2,3}\d{3}$/i;

export const SECTION_REGEX = /^[A-Z0-9]{1,3}$/;

/**
 * Validates USN against BMSCE pattern. Accepts lowercase and uppercase.
 */
export function isValidUsn(usn) {
  if (typeof usn !== "string") return false;
  return USN_REGEX.test(usn.trim());
}

/**
 * Normalizes USN by trimming and uppercasing.
 */
export function normalizeUsn(usn) {
  if (typeof usn !== "string") return "";
  return usn.trim().toUpperCase();
}

/**
 * Validates branch against canonical list (case-insensitive).
 * Returns the canonical branch name or null if invalid.
 */
export function validateBranch(branch) {
  if (typeof branch !== "string") return null;
  const trimmed = branch.trim();
  const found = ALLOWED_BRANCHES.find(
    (b) => b.toLowerCase() === trimmed.toLowerCase()
  );
  return found || null;
}

/**
 * Validates section: 1-3 alphanumeric characters, trimmed and uppercase.
 * Returns normalized section or null if invalid.
 */
export function validateSection(section) {
  if (typeof section !== "string") return null;
  const normalized = section.trim().toUpperCase();
  if (normalized.length >= 1 && normalized.length <= 3 && SECTION_REGEX.test(normalized)) {
    return normalized;
  }
  return null;
}
