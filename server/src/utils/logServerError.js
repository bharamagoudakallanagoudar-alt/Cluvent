const MONGODB_URI_PATTERN = /mongodb(?:\+srv)?:\/\/[^\s"'`]+/gi;
const EMAIL_PATTERN = /\b[\w.%+-]+@[\w.-]+\.[A-Z]{2,}\b/gi;
const BEARER_PATTERN = /\bBearer\s+[^\s,;"']+/gi;
const JWT_PATTERN = /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g;
const TOKEN_FIELD_PATTERN = /\b(?:access|refresh|id)?[_-]?token\b\s*[:=]\s*["']?[^\s,;"']+/gi;

function redactSensitiveText(value) {
  return String(value || "Unknown error")
    .replace(MONGODB_URI_PATTERN, "[REDACTED_MONGODB_URI]")
    .replace(EMAIL_PATTERN, "[REDACTED_EMAIL]")
    .replace(BEARER_PATTERN, "Bearer [REDACTED_TOKEN]")
    .replace(JWT_PATTERN, "[REDACTED_TOKEN]")
    .replace(TOKEN_FIELD_PATTERN, "token=[REDACTED_TOKEN]");
}

/** Log only the operation and sanitized error details; never include request data. */
export function logServerError(operation, error) {
  console.error({
    operation,
    message: redactSensitiveText(error?.message),
    stack: redactSensitiveText(error?.stack),
  });
}
