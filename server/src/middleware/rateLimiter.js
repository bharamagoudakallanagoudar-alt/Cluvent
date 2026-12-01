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



