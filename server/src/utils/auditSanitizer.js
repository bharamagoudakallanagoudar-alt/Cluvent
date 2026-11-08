const SENSITIVE_KEY_REGEX = /password|passwordHash|token|authorization|secret|jwt/i;
const MAX_STRING_LENGTH = 500;
const MAX_DEPTH = 3;

/**
 * Recursively sanitizes an audit details object.
 * - Drops keys matching sensitive patterns (passwords, tokens, secrets, auth headers).
 * - Truncates strings to 500 characters.
 * - Caps recursive depth to 3 levels.
 */
export function sanitizeAuditDetails(details, depth = 0) {
  if (details === null || details === undefined) {
    return details;
  }

  if (typeof details === "string") {
    return details.length > MAX_STRING_LENGTH
      ? details.slice(0, MAX_STRING_LENGTH)
      : details;
  }

  if (typeof details !== "object") {
    return details;
  }

  // Handle Dates, Regex, Buffers, ObjectIds directly
  if (details instanceof Date || details instanceof RegExp) {
    return details;
  }

  // Handle Mongoose / MongoDB ObjectId or anything with toHexString
  if (typeof details.toHexString === "function") {
    return details.toString();
  }

  if (depth > MAX_DEPTH) {
    return "[Depth Exceeded]";
  }

  if (Array.isArray(details)) {
    return details.map((item) => sanitizeAuditDetails(item, depth + 1));
  }

  const sanitized = {};
  for (const [key, value] of Object.entries(details)) {
    if (SENSITIVE_KEY_REGEX.test(key)) {
      continue;
    }
    sanitized[key] = sanitizeAuditDetails(value, depth + 1);
  }

  return sanitized;
}

