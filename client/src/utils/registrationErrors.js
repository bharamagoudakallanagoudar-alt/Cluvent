/**
 * client/src/utils/registrationErrors.js
 *
 * Pure helper function to map and disambiguate server error responses
 * for event registration and cancellation flows.
 */

export const REGISTRATION_ERROR_CODES = {
  ACTIVE_REGISTRATION_LIMIT: "ACTIVE_REGISTRATION_LIMIT",
  REGISTRATION_RATE_LIMITED: "REGISTRATION_RATE_LIMITED",
  EVENT_ALREADY_STARTED: "EVENT_ALREADY_STARTED",
  EVENT_FULL: "EVENT_FULL",
  ALREADY_REGISTERED: "ALREADY_REGISTERED",
  GENERIC_ERROR: "GENERIC_ERROR",
};

/**
 * Disambiguates an error thrown by the registration API.
 *
 * @param {Object} err - Error object thrown by apiRequest
 * @param {boolean} [hasExistingQr=false] - Whether a verified QR exists for this event
 * @returns {{
 *   code: string,
 *   message: string,
 *   isLimitReached: boolean,
 *   isRateLimited: boolean,
 *   isEventFull: boolean,
 *   isDuplicate: boolean,
 *   isAlreadyStarted: boolean,
 *   showMyRegistrationsLink: boolean,
 *   retryAfter: number | null
 * }}
 */
export function mapRegistrationError(err, hasExistingQr = false) {
  const status = err?.status ?? null;
  const data = err?.data ?? {};
  const serverCode = data.code ?? null;
  const rawMessage = data.message ?? err?.message ?? "";

  // 1. Per-user active upcoming registration limit reached
  if (serverCode === REGISTRATION_ERROR_CODES.ACTIVE_REGISTRATION_LIMIT) {
    return {
      code: REGISTRATION_ERROR_CODES.ACTIVE_REGISTRATION_LIMIT,
      message:
        rawMessage ||
        "You have reached your active upcoming registrations limit. Cancel an existing registration to register for new events.",
      isLimitReached: true,
      isRateLimited: false,
      isEventFull: false,
      isDuplicate: false,
      isAlreadyStarted: false,
      showMyRegistrationsLink: true,
      retryAfter: null,
    };
  }

  // 2. Cancellation attempted after event has already started
  if (
    serverCode === REGISTRATION_ERROR_CODES.EVENT_ALREADY_STARTED ||
    (status === 409 && /already started/i.test(rawMessage))
  ) {
    return {
      code: REGISTRATION_ERROR_CODES.EVENT_ALREADY_STARTED,
      message:
        rawMessage ||
        "Registration cannot be cancelled after the event has started.",
      isLimitReached: false,
      isRateLimited: false,
      isEventFull: false,
      isDuplicate: false,
      isAlreadyStarted: true,
      showMyRegistrationsLink: false,
      retryAfter: null,
    };
  }

  // 3. Rate limited (429 or explicit code)
  if (
    status === 429 ||
    serverCode === REGISTRATION_ERROR_CODES.REGISTRATION_RATE_LIMITED
  ) {
    const parsedRetry = parseInt(err?.retryAfter, 10);
    const retryAfter = !isNaN(parsedRetry) && parsedRetry > 0 ? parsedRetry : 60;
    return {
      code: REGISTRATION_ERROR_CODES.REGISTRATION_RATE_LIMITED,
      message:
        rawMessage ||
        "Too many registration changes. Please try again after 15 minutes.",
      isLimitReached: false,
      isRateLimited: true,
      isEventFull: false,
      isDuplicate: false,
      isAlreadyStarted: false,
      showMyRegistrationsLink: false,
      retryAfter,
    };
  }

  // 4. Duplicate registration (409 where user already has a seat)
  if (
    hasExistingQr ||
    (status === 409 && /already registered|waitlist/i.test(rawMessage))
  ) {
    return {
      code: REGISTRATION_ERROR_CODES.ALREADY_REGISTERED,
      message:
        rawMessage || "You are already registered for this event.",
      isLimitReached: false,
      isRateLimited: false,
      isEventFull: false,
      isDuplicate: true,
      isAlreadyStarted: false,
      showMyRegistrationsLink: false,
      retryAfter: null,
    };
  }

  // 5. Plain event full / closed (409)
  if (
    status === 409 &&
    !hasExistingQr &&
    (/full|no longer accepting/i.test(rawMessage) || !serverCode)
  ) {
    return {
      code: REGISTRATION_ERROR_CODES.EVENT_FULL,
      message: "This event is now full.",
      isLimitReached: false,
      isRateLimited: false,
      isEventFull: true,
      isDuplicate: false,
      isAlreadyStarted: false,
      showMyRegistrationsLink: false,
      retryAfter: null,
    };
  }

  // 6. Generic or other error
  return {
    code: serverCode || REGISTRATION_ERROR_CODES.GENERIC_ERROR,
    message: rawMessage || "Registration failed. Please try again.",
    isLimitReached: false,
    isRateLimited: false,
    isEventFull: false,
    isDuplicate: false,
    isAlreadyStarted: false,
    showMyRegistrationsLink: false,
    retryAfter: null,
  };
}
