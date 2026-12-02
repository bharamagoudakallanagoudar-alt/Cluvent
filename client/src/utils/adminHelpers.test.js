import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  ADMIN_EVENT_QUEUE_TABS,
  REJECT_REASON_MAX,
  parseAdminQueueQuery,
  buildAdminQueueSearchParams,
  validateRejectReason,
  resolveLeadClubSelection,
  resolveVenueCalendarBooking,
} from "./adminHelpers.js";

describe("adminHelpers pure functions", () => {
  test("parseAdminQueueQuery and buildAdminQueueSearchParams handle defaults and valid params", () => {
    assert.deepEqual(parseAdminQueueQuery(new URLSearchParams("")), {
      status: "pending",
      page: 1,
    });
    assert.deepEqual(parseAdminQueueQuery(new URLSearchParams("status=APPROVED&page=3")), {
      status: "approved",
      page: 3,
    });
    assert.deepEqual(parseAdminQueueQuery(new URLSearchParams("status=unknown&page=-2")), {
      status: "pending",
      page: 1,
    });
    assert.equal(ADMIN_EVENT_QUEUE_TABS.length, 4);

    assert.equal(buildAdminQueueSearchParams({ status: "pending", page: 1 }).toString(), "");
    assert.equal(
      buildAdminQueueSearchParams({ status: "rejected", page: 2 }).toString(),
      "status=rejected&page=2"
    );
  });

  test("validateRejectReason trims whitespace and enforces 1..500 character limit", () => {
    assert.equal(validateRejectReason(null).valid, false);
    assert.equal(validateRejectReason("   \n\t  ").valid, false);

    const exact500 = "a".repeat(REJECT_REASON_MAX);
    const validRes = validateRejectReason(`  ${exact500}  `);
    assert.equal(validRes.valid, true);
    assert.equal(validRes.length, 500);
    assert.equal(validRes.trimmed, exact500);

    const tooLong = "a".repeat(REJECT_REASON_MAX + 1);
    const invalidLong = validateRejectReason(tooLong);
    assert.equal(invalidLong.valid, false);
    assert.equal(invalidLong.length, 501);
  });

  test("resolveLeadClubSelection filters unassigned clubs and handles requested vs claimed club", () => {
    const clubs = [
      { id: "c1", name: "ACM BMSCE", leadId: null, leadName: null },
      { id: "c2", name: "IEEE Student Branch", leadId: "u9", leadName: "Rohan K" },
      { id: "c3", name: "Robotics Club", leadId: null, leadName: null },
    ];

    const availableReq = resolveLeadClubSelection({ id: "l1", clubId: "c1" }, clubs);
    assert.deepEqual(
      availableReq.unassignedClubs.map((c) => c.id),
      ["c1", "c3"]
    );
    assert.equal(availableReq.initialClubId, "c1");
    assert.equal(availableReq.requestedClubClaimed, false);

    const claimedReq = resolveLeadClubSelection({ id: "l2", clubId: "c2" }, clubs);
    assert.equal(claimedReq.initialClubId, "");
    assert.equal(claimedReq.requestedClubClaimed, true);
    assert.equal(claimedReq.requestedClubName, "IEEE Student Branch");
    assert.equal(claimedReq.claimedByName, "Rohan K");

    const noReq = resolveLeadClubSelection({ id: "l3", clubId: null }, clubs);
    assert.equal(noReq.initialClubId, "");
    assert.equal(noReq.requestedClubClaimed, false);
  });

  test("resolveVenueCalendarBooking displays full admin details and safely falls back to Booked when missing", () => {
    // Non-admin masked
    assert.deepEqual(
      resolveVenueCalendarBooking({ venueId: "v1", isOwnClub: false }, false),
      { label: "Booked", chipText: "Booked", clubName: null, isMasked: true, isOwn: false }
    );

    // Admin with full fields
    assert.deepEqual(
      resolveVenueCalendarBooking(
        { id: "e1", title: "Cloud Workshop", clubName: "ACM BMSCE", isOwnClub: false },
        true
      ),
      {
        label: "Cloud Workshop",
        chipText: "ACM BMSCE",
        clubName: "ACM BMSCE",
        isMasked: false,
        isOwn: true,
      }
    );

    // Admin mode safety fallback when title or clubName is missing
    assert.deepEqual(
      resolveVenueCalendarBooking(
        { venueId: "v1", venueName: "Auditorium 1", startTime: "x", endTime: "y", isOwnClub: false },
        true
      ),
      { label: "Booked", chipText: "Booked", clubName: null, isMasked: true, isOwn: false }
    );
    assert.deepEqual(
      resolveVenueCalendarBooking({ title: "Only Title", clubName: "" }, true),
      { label: "Booked", chipText: "Booked", clubName: null, isMasked: true, isOwn: false }
    );
  });
});
