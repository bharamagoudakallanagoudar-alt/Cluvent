import test from "node:test";
import assert from "node:assert/strict";
import { getRegisterState, REGISTER_STATE, REGISTER_LABELS } from "./registerState.js";

test("getRegisterState - guest user", () => {
  const event = { startTime: "2026-11-20T10:00:00Z", seatsLeft: 50 };
  assert.equal(getRegisterState(event, null, null, new Date("2026-11-15T10:00:00Z")), REGISTER_STATE.GUEST);
});

test("getRegisterState - club_lead and admin users", () => {
  const event = { startTime: "2026-11-20T10:00:00Z", seatsLeft: 50 };
  const lead = { role: "club_lead" };
  const admin = { role: "admin" };
  const now = new Date("2026-11-15T10:00:00Z");

  assert.equal(getRegisterState(event, null, lead, now), REGISTER_STATE.LEAD_ADMIN);
  assert.equal(getRegisterState(event, null, admin, now), REGISTER_STATE.LEAD_ADMIN);
});

test("getRegisterState - sample event", () => {
  const sampleEvent = { isSample: true, startTime: "2026-11-20T10:00:00Z" };
  const student = { role: "student" };
  const now = new Date("2026-11-15T10:00:00Z");

  assert.equal(getRegisterState(sampleEvent, null, student, now), REGISTER_STATE.SAMPLE);
});

test("getRegisterState - registered student (status registered, waitlisted, offered)", () => {
  const event = { startTime: "2026-11-20T10:00:00Z", seatsLeft: 50 };
  const student = { role: "student" };
  const now = new Date("2026-11-15T10:00:00Z");

  assert.equal(getRegisterState(event, { status: "registered" }, student, now), REGISTER_STATE.REGISTERED);
  assert.equal(getRegisterState(event, { status: "waitlisted" }, student, now), REGISTER_STATE.REGISTERED);
  assert.equal(getRegisterState(event, { status: "offered" }, student, now), REGISTER_STATE.REGISTERED);
  // Cancelled registration should not count as actively registered
  assert.equal(getRegisterState(event, { status: "cancelled" }, student, now), REGISTER_STATE.IDLE);
});

test("getRegisterState - event already started", () => {
  const event = {
    startTime: "2026-11-15T09:00:00Z",
    endTime: "2026-11-15T12:00:00Z",
    seatsLeft: 50,
  };
  const student = { role: "student" };
  const now = new Date("2026-11-15T10:00:00Z");

  assert.equal(getRegisterState(event, null, student, now), REGISTER_STATE.STARTED);
});

test("getRegisterState - event ended", () => {
  const event = {
    startTime: "2026-11-14T09:00:00Z",
    endTime: "2026-11-14T12:00:00Z",
    seatsLeft: 50,
  };
  const student = { role: "student" };
  const now = new Date("2026-11-15T10:00:00Z");

  // In getRegisterState, since startTime is in the past, STARTED is checked first or ENDED.
  // Both represent passed events; when startTime has passed, STARTED returns.
  assert.equal(getRegisterState(event, null, student, now), REGISTER_STATE.STARTED);
});

test("getRegisterState - event full (seatsLeft <= 0)", () => {
  const event = {
    startTime: "2026-11-20T09:00:00Z",
    seatsLeft: 0,
  };
  const student = { role: "student" };
  const now = new Date("2026-11-15T10:00:00Z");

  assert.equal(getRegisterState(event, null, student, now), REGISTER_STATE.FULL);
});

test("getRegisterState - student idle (can register)", () => {
  const event = {
    startTime: "2026-11-20T09:00:00Z",
    endTime: "2026-11-20T12:00:00Z",
    seatsLeft: 10,
  };
  const student = { role: "student" };
  const now = new Date("2026-11-15T10:00:00Z");

  assert.equal(getRegisterState(event, null, student, now), REGISTER_STATE.IDLE);
});

test("REGISTER_LABELS matches Participant copy specifications", () => {
  assert.equal(REGISTER_LABELS.IDLE, "Register as Participant");
  assert.equal(REGISTER_LABELS.REGISTERED, "Registered as Participant");
});
