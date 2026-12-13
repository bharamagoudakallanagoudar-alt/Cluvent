import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { getTrendingEvents, getUpcomingWeekendEvents, groupEventsByIstMonth } from "./eventSections.js";

describe("eventSections", () => {
  it("groups by IST month and sorts events by start time", () => {
    const lateDecember = { id: "dec-2", startTime: "2026-12-31T18:00:00.000Z" };
    const january = { id: "jan", startTime: "2026-12-31T20:00:00.000Z" };
    const earlyDecember = { id: "dec-1", startTime: "2026-12-01T00:00:00.000Z" };

    assert.deepEqual(
      groupEventsByIstMonth([lateDecember, january, earlyDecember]).map((group) => ({
        label: group.label,
        ids: group.events.map((event) => event.id),
      })),
      [
        { label: "December 2026", ids: ["dec-1", "dec-2"] },
        { label: "January 2027", ids: ["jan"] },
      ]
    );
  });

  it("selects Friday through Sunday of the current weekend in IST", () => {
    const now = "2026-12-11T00:00:00.000Z"; // Friday 05:30 IST
    const events = [
      { id: "friday", startTime: "2026-12-11T02:00:00.000Z" },
      { id: "saturday-boundary", startTime: "2026-12-11T18:45:00.000Z" }, // Saturday 00:15 IST
      { id: "sunday", startTime: "2026-12-13T18:00:00.000Z" },
      { id: "monday", startTime: "2026-12-14T00:00:00.000Z" }, // Monday 05:30 IST
    ];

    assert.deepEqual(getUpcomingWeekendEvents(events, now).map((event) => event.id), [
      "friday",
      "saturday-boundary",
      "sunday",
    ]);
  });

  it("uses the next Friday to Sunday when the current IST day is Monday through Thursday", () => {
    const now = "2026-12-14T00:00:00.000Z"; // Monday 05:30 IST
    const events = [
      { id: "monday", startTime: "2026-12-14T03:00:00.000Z" },
      { id: "next-friday", startTime: "2026-12-18T03:00:00.000Z" },
      { id: "next-sunday", startTime: "2026-12-20T03:00:00.000Z" },
      { id: "next-monday", startTime: "2026-12-21T03:00:00.000Z" },
    ];

    assert.deepEqual(getUpcomingWeekendEvents(events, now).map((event) => event.id), [
      "next-friday",
      "next-sunday",
    ]);
  });

  it("ranks trending events by existing capacity and seats-left data, excluding unrankable events", () => {
    const mostRegistered = {
      id: "most",
      capacity: 100,
      seatsLeft: 12,
      startTime: "2027-01-18T05:30:00.000Z",
    };
    const fewerRegistered = {
      id: "fewer",
      capacity: 60,
      seatsLeft: 35,
      startTime: "2027-01-17T05:30:00.000Z",
    };
    const unbounded = { id: "unbounded", capacity: null, seatsLeft: null };
    const noRegistrations = { id: "empty", capacity: 20, seatsLeft: 20 };

    assert.deepEqual(
      getTrendingEvents([fewerRegistered, unbounded, noRegistrations, mostRegistered]).map((item) => [
        item.event.id,
        item.registrationCount,
      ]),
      [["most", 88], ["fewer", 25]]
    );
  });
});
