import test from "node:test";
import assert from "node:assert/strict";
import { getVolunteerSlotsAvailable, getVolunteerStatusLabel, mapVolunteerError, summarizeVolunteerSources, getVolunteerPointsVerification } from "./volunteerHelpers.js";

test("volunteer slots account for disabled, full, and expired recruitment", () => {
  const now = new Date("2026-12-13T00:00:00Z");
  assert.deepEqual(getVolunteerSlotsAvailable({ enabled: false, slotsAvailable: 3 }, now), { open: false, slots: 0, reason: "closed" });
  assert.deepEqual(getVolunteerSlotsAvailable({ enabled: true, slotsAvailable: 0 }, now), { open: false, slots: 0, reason: "full" });
  assert.deepEqual(getVolunteerSlotsAvailable({ enabled: true, slotsAvailable: 3, deadline: "2026-12-12T00:00:00Z" }, now), { open: false, slots: 0, reason: "closed" });
});

test("volunteer status and error codes have friendly labels", () => {
  assert.equal(getVolunteerStatusLabel("pending"), "Pending");
  assert.equal(getVolunteerStatusLabel("approved"), "Approved");
  assert.equal(getVolunteerStatusLabel("rejected"), "Not selected");
  assert.match(mapVolunteerError({ data: { code: "VOLUNTEER_SLOTS_FULL_OR_CLOSED" } }), /slots are full/i);
});

test("source totals and points verification summary default safely", () => {
  assert.deepEqual(summarizeVolunteerSources({ volunteer: { total: 10, verified: 4, pending: 6 } }), {
    attendee: { total: 0, verified: 0, pending: 0 }, volunteer: { total: 10, verified: 4, pending: 6 },
  });
  assert.equal(getVolunteerPointsVerification({ pointsLedgerId: "ledger1" }, [{ _id: "ledger1", verification: { status: "pending" } }]), "Pending verification");
});
