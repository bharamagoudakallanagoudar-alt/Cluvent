/**
 * client/src/utils/registerState.js
 *
 * Pure function to derive the registration button state from data alone.
 * No side effects, no API calls, no React hooks.
 *
 * Returns one of these string constants (exported as REGISTER_STATE):
 *   GUEST          – user is not authenticated
 *   LEAD_ADMIN     – user is club_lead or admin (not eligible)
 *   SAMPLE         – event is a sample/demo event (isSample === true)
 *   REGISTERED     – student already has an active registration
 *   STARTED        – event start time has passed (startTime <= now)
 *   ENDED          – event end time has passed (endTime <= now)
 *   FULL           – seatsLeft === 0
 *   IDLE           – student can register (all checks pass)
 *
 * Priority order (top wins):
 *   GUEST → LEAD_ADMIN → SAMPLE → REGISTERED → STARTED → ENDED → FULL → IDLE
 *
 * Fields used from event: startTime, endTime, seatsLeft, isSample
 * Fields used from registration: { status } or null/undefined
 * Fields used from user: role, or null/undefined for guest
 */

export const REGISTER_STATE = Object.freeze({
  GUEST: "guest",
  LEAD_ADMIN: "lead_admin",
  SAMPLE: "sample",
  REGISTERED: "registered",
  STARTED: "started",
  ENDED: "ended",
  FULL: "full",
  IDLE: "idle",
});

export const REGISTER_LABELS = Object.freeze({
  IDLE: "Register as Participant",
  REGISTERING: "Registering…",
  REGISTERED: "Registered as Participant",
  SAMPLE: "Sample event",
  STARTED: "Event has started",
  ENDED: "Event ended",
  FULL: "Event full",
  LEAD_ADMIN: "Registration is for students.",
  GUEST: "Log in to register",
});

/**
 * @param {object|null} event       The event object from the API / sample data.
 * @param {object|null} registration The student's registration for this event, or null.
 * @param {object|null} user        The authenticated user, or null for guest.
 * @param {Date}        now         Current timestamp (injected for testability).
 * @returns {string}  One of REGISTER_STATE values.
 */
export function getRegisterState(event, registration, user, now) {
  if (!user) return REGISTER_STATE.GUEST;
  if (user.role === "club_lead" || user.role === "admin")
    return REGISTER_STATE.LEAD_ADMIN;
  if (event?.isSample) return REGISTER_STATE.SAMPLE;

  const isActiveReg =
    registration &&
    (registration.status === "registered" ||
      registration.status === "waitlisted" ||
      registration.status === "offered");
  if (isActiveReg) return REGISTER_STATE.REGISTERED;

  const startTime = event?.startTime ? new Date(event.startTime) : null;
  const endTime = event?.endTime ? new Date(event.endTime) : null;

  if (startTime && !isNaN(startTime.getTime()) && startTime <= now)
    return REGISTER_STATE.STARTED;

  if (endTime && !isNaN(endTime.getTime()) && endTime <= now)
    return REGISTER_STATE.ENDED;

  if (typeof event?.seatsLeft === "number" && event.seatsLeft <= 0)
    return REGISTER_STATE.FULL;

  return REGISTER_STATE.IDLE;
}
