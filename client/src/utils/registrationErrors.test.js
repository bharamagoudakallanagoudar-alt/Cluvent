import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  mapRegistrationError,
  REGISTRATION_ERROR_CODES,
} from "./registrationErrors.js";

describe("registrationErrors utility", () => {
  it("maps ACTIVE_REGISTRATION_LIMIT 409 to limit message and shows registrations link", () => {
    const error = {
      status: 409,
      data: {
        success: false,
        code: "ACTIVE_REGISTRATION_LIMIT",
        message:
          "You already have 10 active upcoming registrations. Cancel one or wait for an event to end before registering again.",
      },
    };

    const res = mapRegistrationError(error);
    assert.equal(res.code, REGISTRATION_ERROR_CODES.ACTIVE_REGISTRATION_LIMIT);
    assert.equal(res.isLimitReached, true);
    assert.equal(res.showMyRegistrationsLink, true);
    assert.equal(res.isEventFull, false);
    assert.equal(res.isRateLimited, false);
    assert.equal(
      res.message,
      "You already have 10 active upcoming registrations. Cancel one or wait for an event to end before registering again."
    );
  });

  it("maps REGISTRATION_RATE_LIMITED 429 and preserves cooldown duration", () => {
    const error = {
      status: 429,
      retryAfter: "90",
      data: {
        success: false,
        code: "REGISTRATION_RATE_LIMITED",
        message: "Too many registration changes. Please try again after 15 minutes.",
      },
    };

    const res = mapRegistrationError(error);
    assert.equal(res.code, REGISTRATION_ERROR_CODES.REGISTRATION_RATE_LIMITED);
    assert.equal(res.isRateLimited, true);
    assert.equal(res.retryAfter, 90);
    assert.equal(res.isLimitReached, false);
    assert.equal(
      res.message,
      "Too many registration changes. Please try again after 15 minutes."
    );
  });

  it("maps plain 409 full to 'This event is now full.' when no QR exists", () => {
    const error = {
      status: 409,
      data: {
        success: false,
        message: "Event is full or no longer accepting registrations",
      },
    };

    const res = mapRegistrationError(error, false);
    assert.equal(res.code, REGISTRATION_ERROR_CODES.EVENT_FULL);
    assert.equal(res.isEventFull, true);
    assert.equal(res.message, "This event is now full.");
    assert.equal(res.isLimitReached, false);
  });

  it("maps 409 duplicate to ALREADY_REGISTERED when QR exists", () => {
    const error = {
      status: 409,
      data: {
        success: false,
        message: "You are already registered or on waitlist for this event",
      },
    };

    const res = mapRegistrationError(error, true);
    assert.equal(res.code, REGISTRATION_ERROR_CODES.ALREADY_REGISTERED);
    assert.equal(res.isDuplicate, true);
    assert.equal(res.isEventFull, false);
  });

  it("maps EVENT_ALREADY_STARTED 409 to cancellation boundary message", () => {
    const error = {
      status: 409,
      data: {
        success: false,
        code: "EVENT_ALREADY_STARTED",
        message: "Registration cannot be cancelled after the event has started",
      },
    };

    const res = mapRegistrationError(error);
    assert.equal(res.code, REGISTRATION_ERROR_CODES.EVENT_ALREADY_STARTED);
    assert.equal(res.isAlreadyStarted, true);
    assert.equal(
      res.message,
      "Registration cannot be cancelled after the event has started"
    );
  });

  it("handles empty or generic errors gracefully", () => {
    const res1 = mapRegistrationError(null);
    assert.equal(res1.code, REGISTRATION_ERROR_CODES.GENERIC_ERROR);
    assert.equal(res1.message, "Registration failed. Please try again.");

    const res2 = mapRegistrationError(new Error("Network connection dropped"));
    assert.equal(res2.message, "Network connection dropped");
  });
});
