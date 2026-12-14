import crypto from "crypto";
import rateLimit from "express-rate-limit";

/**
 * Creates a rate limiter instance for sensitive authentication endpoints.
 * Disabled by default in tests unless `enabledInTest: true`.
 *
 * @param {Object} options
 * @param {number} [options.windowMs] - Window duration in milliseconds (default 15 minutes)
 * @param {number} [options.max] - Max requests per window per IP (default 20)
 * @param {boolean} [options.enabledInTest] - Explicitly enable during tests
 */
export function createAuthRateLimiter(options = {}) {
  const windowMs = options.windowMs || Number(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000;
  const max = options.max || Number(process.env.RATE_LIMIT_MAX) || 20;

  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => process.env.NODE_ENV === "test" && !options.enabledInTest,
    handler: (_req, res) => {
      res.status(429).json({
        success: false,
        message: "Too many requests from this IP, please try again after 15 minutes.",
      });
    },
  });
}

/**
 * Creates a rate limiter instance for Google authentication endpoint.
 * High per-IP threshold suitable for shared campus networks.
 * Disabled by default in tests unless `enabledInTest: true`.
 *
 * @param {Object} options
 * @param {number} [options.windowMs] - Window duration in milliseconds (default 15 minutes)
 * @param {number} [options.max] - Max requests per window per IP (default 200, configurable via GOOGLE_AUTH_RATE_LIMIT)
 * @param {boolean} [options.enabledInTest] - Explicitly enable during tests
 */
export function createGoogleAuthRateLimiter(options = {}) {
  const windowMs = options.windowMs || 15 * 60 * 1000;
  const max = options.max || Number(process.env.GOOGLE_AUTH_RATE_LIMIT) || 200;

  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => process.env.NODE_ENV === "test" && !options.enabledInTest,
    handler: (_req, res) => {
      res.status(429).json({
        success: false,
        message: "Too many Google sign-in attempts from this IP, please try again after 15 minutes.",
      });
    },
  });
}

/**
 * Creates a rate limiter instance for attendance scanning endpoints.
 * Disabled by default in tests unless `enabledInTest: true`.
 *
 * @param {Object} options
 * @param {number} [options.windowMs] - Window duration in milliseconds (default 1 minute)
 * @param {number} [options.max] - Max requests per window per IP (default 120)
 * @param {boolean} [options.enabledInTest] - Explicitly enable during tests
 */
export function createScanRateLimiter(options = {}) {
  const windowMs = options.windowMs || Number(process.env.SCAN_RATE_LIMIT_WINDOW_MS) || 60 * 1000;
  const max = options.max || Number(process.env.SCAN_RATE_LIMIT_MAX) || 120;

  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => process.env.NODE_ENV === "test" && !options.enabledInTest,
    handler: (_req, res) => {
      res.status(429).json({
        success: false,
        message: "Too many scan attempts, please slow down.",
      });
    },
  });
}

/**
 * Creates a rate limiter instance for public certificate verification.
 * Disabled by default in tests unless `enabledInTest: true`.
 *
 * @param {Object} options
 * @param {number} [options.windowMs] - Window duration in milliseconds (default 1 minute)
 * @param {number} [options.max] - Max requests per window per IP (default 60)
 * @param {boolean} [options.enabledInTest] - Explicitly enable during tests
 */
export function createVerifyRateLimiter(options = {}) {
  const windowMs = options.windowMs || Number(process.env.VERIFY_RATE_LIMIT_WINDOW_MS) || 60 * 1000;
  const max = options.max || Number(process.env.VERIFY_RATE_LIMIT_MAX) || 60;

  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => process.env.NODE_ENV === "test" && !options.enabledInTest,
    handler: (_req, res) => {
      res.status(429).json({
        success: false,
        message: "Too many verification requests, please slow down.",
      });
    },
  });
}

/**
 * Creates a rate limiter instance for public events browsing.
 * Default 600 req/min per IP to accommodate shared campus network IPs.
 * Disabled by default in tests unless `enabledInTest: true`.
 *
 * @param {Object} options
 * @param {number} [options.windowMs] - Window duration in milliseconds (default 1 minute)
 * @param {number} [options.max] - Max requests per window per IP (default 600)
 * @param {boolean} [options.enabledInTest] - Explicitly enable during tests
 */
export function createPublicEventsRateLimiter(options = {}) {
  const windowMs = options.windowMs || Number(process.env.PUBLIC_EVENTS_RATE_LIMIT_WINDOW_MS) || 60 * 1000;
  const max = options.max || Number(process.env.PUBLIC_EVENTS_RATE_LIMIT_MAX) || 600;

  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => process.env.NODE_ENV === "test" && !options.enabledInTest,
    handler: (_req, res) => {
      res.status(429).json({
        success: false,
        message: "Too many requests for public events, please slow down.",
      });
    },
  });
}

/**
 * Creates a rate limiter instance for proctor endpoints.
 */
export function createProctorRateLimiter(options = {}) {
  const windowMs = options.windowMs || 15 * 60 * 1000;
  const max = options.max || 300;

  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => process.env.NODE_ENV === "test" && !options.enabledInTest,
    handler: (_req, res) => {
      res.status(429).json({
        success: false,
        message: "Too many requests, please slow down.",
      });
    },
  });
}

export const proctorRateLimiter = createProctorRateLimiter();

/**
 * Creates a shared per-user limiter for registration and cancellation writes.
 */
export function createRegistrationRateLimiter(options = {}) {
  const windowMs = options.windowMs || 15 * 60 * 1000;
  const max = options.max || Number(process.env.REGISTRATION_RATE_LIMIT) || 30;

  return rateLimit({
    windowMs,
    max,
    keyGenerator: (req) => req.user.id,
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => process.env.NODE_ENV === "test" && !options.enabledInTest,
    handler: (_req, res) => {
      res.status(429).json({
        success: false,
        code: "REGISTRATION_RATE_LIMITED",
        message: "Too many registration changes. Please try again after 15 minutes.",
      });
    },
  });
}

export const registrationRateLimiter = createRegistrationRateLimiter();

export function createVolunteerMutationRateLimiter(options = {}) {
  const windowMs = options.windowMs || 15 * 60 * 1000;
  const max = options.max || Number(process.env.VOLUNTEER_RATE_LIMIT) || 30;
  return rateLimit({
    windowMs,
    max,
    keyGenerator: (req) => req.user.id,
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => process.env.NODE_ENV === "test" && !options.enabledInTest,
    handler: (_req, res) => res.status(429).json({
      success: false,
      code: "VOLUNTEER_RATE_LIMITED",
      message: "Too many volunteer changes. Please try again later.",
    }),
  });
}

export const volunteerMutationRateLimiter = createVolunteerMutationRateLimiter();

/**
 * Creates a rate limiter instance for authenticated dashboard / calendar read endpoints.
 * Disabled by default in tests unless `enabledInTest: true`.
 */
export function createDashboardReadRateLimiter(options = {}) {
  const windowMs = options.windowMs || 15 * 60 * 1000;
  const max = options.max || Number(process.env.DASHBOARD_READ_RATE_LIMIT) || 300;

  return rateLimit({
    windowMs,
    max,
    keyGenerator: (req) => req.user?.id || req.ip,
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => process.env.NODE_ENV === "test" && !options.enabledInTest,
    handler: (_req, res) => {
      res.status(429).json({
        success: false,
        message: "Too many requests, please slow down.",
      });
    },
  });
}

export const dashboardReadRateLimiter = createDashboardReadRateLimiter();

/**
 * Hashes normalized email with SHA-256 so rate-limit stores never retain raw email addresses.
 */
export function hashEmailForRateLimit(rawEmail) {
  if (typeof rawEmail !== "string") return null;
  const normalized = rawEmail.trim().toLowerCase();
  if (!normalized) return null;
  return crypto.createHash("sha256").update(normalized).digest("hex");
}

/**
 * Per-IP limiter for POST /api/auth/forgot-password (default 20 requests per 15 minutes).
 * Runs identically regardless of whether the submitted email exists.
 */
export function createForgotPasswordIpLimiter(options = {}) {
  const windowMs =
    options.windowMs || Number(process.env.FORGOT_PASSWORD_IP_WINDOW_MS) || 15 * 60 * 1000;
  const max = options.max || Number(process.env.FORGOT_PASSWORD_IP_MAX) || 20;

  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => process.env.NODE_ENV === "test" && !options.enabledInTest,
    handler: (_req, res) => {
      res.status(429).json({
        success: false,
        message: "Too many password reset requests. Please try again later.",
      });
    },
  });
}

/**
 * Per-email limiter for POST /api/auth/forgot-password (default 5 requests per hour).
 * Keys strictly on SHA-256(normalized email) — never logs or stores raw emails.
 */
export function createForgotPasswordEmailLimiter(options = {}) {
  const windowMs =
    options.windowMs || Number(process.env.FORGOT_PASSWORD_EMAIL_WINDOW_MS) || 60 * 60 * 1000;
  const max = options.max || Number(process.env.FORGOT_PASSWORD_EMAIL_MAX) || 5;

  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    validate: false,
    keyGenerator: (req) => {
      const emailHash = hashEmailForRateLimit(req.body?.email);
      if (emailHash) return `fp_em:${emailHash}`;
      const ipHash = crypto
        .createHash("sha256")
        .update(String(req.ip || "unknown"))
        .digest("hex");
      return `fp_ip:${ipHash}`;
    },
    skip: () => process.env.NODE_ENV === "test" && !options.enabledInTest,
    handler: (_req, res) => {
      res.status(429).json({
        success: false,
        message: "Too many password reset requests. Please try again later.",
      });
    },
  });
}



