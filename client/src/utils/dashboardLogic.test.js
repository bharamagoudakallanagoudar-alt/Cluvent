import test from "node:test";
import assert from "node:assert/strict";
import {
  splitRegistrationsByTime,
  formatCountdown,
  filterSuggestedEvents,
  mergeYourTrail,
} from "./dashboardLogic.js";

test("splitRegistrationsByTime - separates upcoming, happeningNow, past by endTime", () => {
  const now = new Date("2026-11-15T10:00:00Z");

  const registrations = [
    // 1. Happening now: started at 09:00, ends at 12:00
    {
      _id: "reg1",
      status: "registered",
      attended: false,
      eventId: {
        _id: "ev1",
        title: "Active Event",
        startTime: "2026-11-15T09:00:00Z",
        endTime: "2026-11-15T12:00:00Z",
      },
    },
    // 2. Upcoming: starts at 14:00, ends at 17:00
    {
      _id: "reg2",
      status: "registered",
      attended: false,
      eventId: {
        _id: "ev2",
        title: "Future Event",
        startTime: "2026-11-15T14:00:00Z",
        endTime: "2026-11-15T17:00:00Z",
      },
    },
    // 3. Past: ended at 08:00
    {
      _id: "reg3",
      status: "registered",
      attended: true,
      eventId: {
        _id: "ev3",
        title: "Finished Event",
        startTime: "2026-11-15T06:00:00Z",
        endTime: "2026-11-15T08:00:00Z",
      },
    },
    // 4. Cancelled: even if future, goes to past
    {
      _id: "reg4",
      status: "cancelled",
      attended: false,
      eventId: {
        _id: "ev4",
        title: "Cancelled Future Event",
        startTime: "2026-11-16T10:00:00Z",
        endTime: "2026-11-16T12:00:00Z",
      },
    },
  ];

  const result = splitRegistrationsByTime(registrations, now);

  assert.equal(result.happeningNow.length, 1);
  assert.equal(result.happeningNow[0].eventId.title, "Active Event");

  assert.equal(result.upcoming.length, 1);
  assert.equal(result.upcoming[0].eventId.title, "Future Event");

  assert.equal(result.past.length, 2);
  assert.equal(result.registeredCount, 2); // upcoming + happeningNow
  assert.equal(result.attendedCount, 1);
});

test("formatCountdown - returns correct messages depending on time remaining", () => {
  const now = new Date("2026-11-15T10:00:00Z");

  // 1. Happening now
  const activeEvent = {
    startTime: "2026-11-15T09:00:00Z",
    endTime: "2026-11-15T12:00:00Z",
  };
  assert.equal(formatCountdown(activeEvent, now), "Happening now");

  // 2. Starts in < 1 hour (e.g. in 45m 20s)
  const in45m = {
    startTime: "2026-11-15T10:45:20Z",
    endTime: "2026-11-15T12:00:00Z",
  };
  assert.equal(formatCountdown(in45m, now), "Starts in 45m 20s");

  // 3. Starts in between 1 and 48 hours (e.g. in 3h 15m)
  const in3h = {
    startTime: "2026-11-15T13:15:00Z",
    endTime: "2026-11-15T15:00:00Z",
  };
  assert.equal(formatCountdown(in3h, now), "Starts in 3h 15m");

  // 4. Starts in > 48 hours
  const in3days = {
    startTime: "2026-11-20T04:30:00Z", // 10:00 AM IST
    endTime: "2026-11-20T07:30:00Z", // 01:00 PM IST
  };
  const cd = formatCountdown(in3days, now);
  assert.match(cd, /Nov/);

  // 5. Ended
  const ended = {
    startTime: "2026-11-14T04:30:00Z",
    endTime: "2026-11-14T07:30:00Z",
  };
  assert.equal(formatCountdown(ended, now), "Event ended");
});

test("filterSuggestedEvents - excludes registered & ended events, prioritizes new skills", () => {
  const now = new Date("2026-11-15T10:00:00Z");
  const registeredIds = new Set(["ev-reg"]);
  const studentSkills = { Python: 1 };

  const publicEvents = [
    // Already registered -> exclude
    { _id: "ev-reg", title: "Reg Event", startTime: "2026-11-16T10:00:00Z" },
    // Past event -> exclude
    { _id: "ev-past", title: "Past Event", startTime: "2026-11-14T10:00:00Z", endTime: "2026-11-14T12:00:00Z" },
    // Offers already known skill
    { _id: "ev-known", title: "Python Event", startTime: "2026-11-17T10:00:00Z", skillsTagged: ["Python"] },
    // Offers new skill -> should be prioritized
    { _id: "ev-new", title: "Rust Event", startTime: "2026-11-18T10:00:00Z", skillsTagged: ["Rust"] },
  ];

  const suggested = filterSuggestedEvents(publicEvents, registeredIds, studentSkills, now, 2);

  assert.equal(suggested.length, 2);
  assert.equal(suggested[0]._id, "ev-new"); // New skill first
  assert.equal(suggested[1]._id, "ev-known");
});

test("mergeYourTrail - merges points ledger and attended registrations without points", () => {
  const pointsLedger = [
    {
      _id: "led1",
      eventId: {
        _id: "ev1",
        title: "Coding Hackathon",
        category: "Technical",
        skillsTagged: ["React", "Node.js"],
      },
      points: 20,
      role: "Participant",
      categoryGroup: "college_events",
      creditedAt: "2026-11-10T12:00:00Z",
    },
  ];

  const registrations = [
    // Same event as ledger -> should not duplicate
    {
      _id: "reg1",
      attended: true,
      eventId: { _id: "ev1", title: "Coding Hackathon" },
    },
    // Another attended event, but not in ledger -> shows attended with no points
    {
      _id: "reg2",
      attended: true,
      attendedAt: "2026-11-12T12:00:00Z",
      eventId: { _id: "ev2", title: "Robotics Workshop", category: "Workshop", skillsTagged: ["Robotics"] },
    },
    // Unattended event -> omitted from trail
    {
      _id: "reg3",
      attended: false,
      eventId: { _id: "ev3", title: "Unattended Event" },
    },
  ];

  const trail = mergeYourTrail(pointsLedger, registrations);

  assert.equal(trail.length, 2);
  assert.equal(trail[0].eventId, "ev2"); // Nov 12 is more recent than Nov 10
  assert.equal(trail[0].points, null);
  assert.equal(trail[0].status, "attended_no_points");

  assert.equal(trail[1].eventId, "ev1");
  assert.equal(trail[1].points, 20);
  assert.equal(trail[1].status, "points_credited");
});

test("mergeYourTrail - carries verification status/note and flags rejected rows", () => {
  const ledger = [
    {
      _id: "led1",
      eventId: { _id: "ev1", title: "Pending Event" },
      points: 10,
      creditedAt: "2026-11-10T12:00:00Z",
      status: "credited",
      verification: { status: "pending", note: null, at: null },
    },
    {
      _id: "led2",
      eventId: { _id: "ev2", title: "Rejected Event" },
      points: 5,
      creditedAt: "2026-11-12T12:00:00Z",
      status: "revoked",
      verification: {
        status: "rejected",
        note: "Missing certificate",
        at: "2026-11-13T09:00:00Z",
      },
    },
  ];

  const trail = mergeYourTrail(ledger, []);

  const pending = trail.find((item) => item.eventId === "ev1");
  assert.equal(pending.status, "points_credited");
  assert.equal(pending.verification.status, "pending");

  const rejected = trail.find((item) => item.eventId === "ev2");
  assert.equal(rejected.status, "points_rejected");
  assert.equal(rejected.points, 5);
  assert.equal(rejected.verification.status, "rejected");
  assert.equal(rejected.verification.note, "Missing certificate");
  assert.equal(rejected.verification.by, undefined);
});
