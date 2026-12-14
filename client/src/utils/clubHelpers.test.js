import { describe, test } from "node:test";
import assert from "node:assert/strict";
import process from "node:process";
import {
  getEventStatusMeta,
  toIstDateTimeFields,
  fromIstFieldsToIso,
  findClientVenueClashes,
  formatVenueBookingLabel,
  parseClubQuery,
  buildClubSearchParams,
  validateClubEventForm,
  formatTokenLast4,
  mapScanApiResult,
  getPointsConfirmEligibility,
  buildVolunteerRecruitmentPayload,
} from "./clubHelpers.js";

describe("clubHelpers pure functions", () => {
  test("buildVolunteerRecruitmentPayload validates and normalizes recruitment fields", () => {
    const values = {
      volunteerEnabled: true,
      volunteerRequired: "3",
      volunteerRolesText: " Setup, Registration desk, ,",
      volunteerDeadlineDate: "2026-12-20",
      volunteerDeadlineTime: "18:30",
    };
    const enabled = buildVolunteerRecruitmentPayload(values, { hasVolunteerOption: true });
    assert.equal(enabled.valid, true);
    assert.deepEqual(enabled.payload, {
      enabled: true,
      required: 3,
      roles: ["Setup", "Registration desk"],
      deadline: "2026-12-20T18:30:00.000+05:30",
    });

    const unavailable = buildVolunteerRecruitmentPayload(values, { hasVolunteerOption: false });
    assert.equal(unavailable.valid, true);
    assert.equal(unavailable.payload.enabled, false);
    assert.equal(unavailable.payload.required, 3);

    assert.equal(
      buildVolunteerRecruitmentPayload({ ...values, volunteerRequired: "0" }, { hasVolunteerOption: true }).valid,
      false
    );
    assert.equal(
      buildVolunteerRecruitmentPayload({ ...values, volunteerRolesText: Array(21).fill("Helper").join(",") }, { hasVolunteerOption: true }).valid,
      false
    );
  });

  test("getEventStatusMeta maps all lifecycle statuses to CSS classes", () => {
    assert.deepEqual(getEventStatusMeta("pending"), {
      label: "Pending",
      chipClass: "status-pending",
    });
    assert.deepEqual(getEventStatusMeta("approved"), {
      label: "Approved",
      chipClass: "status-approved",
    });
    assert.deepEqual(getEventStatusMeta("rejected"), {
      label: "Rejected",
      chipClass: "status-rejected",
    });
    assert.deepEqual(getEventStatusMeta("cancelled"), {
      label: "Cancelled",
      chipClass: "status-cancelled",
    });
  });

  test("IST conversion helpers remain exact under non-IST timezone", () => {
    const origTz = process.env.TZ;
    try {
      process.env.TZ = "America/New_York";

      // 2026-12-20T20:00:00.000Z === 2026-12-21 01:30 IST
      const fields = toIstDateTimeFields("2026-12-20T20:00:00.000Z");
      assert.deepEqual(fields, { dateStr: "2026-12-21", timeStr: "01:30" });

      const iso = fromIstFieldsToIso("2026-12-21", "01:30");
      assert.equal(iso, "2026-12-21T01:30:00.000+05:30");
      assert.equal(new Date(iso).toISOString(), "2026-12-20T20:00:00.000Z");

      // Reject impossible calendar date
      assert.equal(fromIstFieldsToIso("2026-02-30", "10:00"), null);
    } finally {
      if (origTz === undefined) delete process.env.TZ;
      else process.env.TZ = origTz;
    }
  });

  test("findClientVenueClashes enforces Rule 1 overlap and allows back-to-back", () => {
    const bookings = [
      {
        id: "ev1",
        venueId: "v1",
        startTime: "2026-12-10T10:00:00.000+05:30",
        endTime: "2026-12-10T12:00:00.000+05:30",
        isOwnClub: false,
      },
      {
        id: "ev2",
        venueId: "v2",
        startTime: "2026-12-10T10:00:00.000+05:30",
        endTime: "2026-12-10T12:00:00.000+05:30",
        status: "approved",
        isOwnClub: true,
        title: "Other Venue",
      },
    ];

    // Overlapping slot on v1 -> clash
    const clashes = findClientVenueClashes({
      venueId: "v1",
      startTime: "2026-12-10T11:00:00.000+05:30",
      endTime: "2026-12-10T13:00:00.000+05:30",
      bookings,
    });
    assert.equal(clashes.length, 1);

    // Back-to-back ending == starting -> allowed
    const backToBack = findClientVenueClashes({
      venueId: "v1",
      startTime: "2026-12-10T12:00:00.000+05:30",
      endTime: "2026-12-10T14:00:00.000+05:30",
      bookings,
    });
    assert.equal(backToBack.length, 0);

    // Excluding self when editing -> allowed
    const excludedSelf = findClientVenueClashes({
      venueId: "v1",
      startTime: "2026-12-10T10:00:00.000+05:30",
      endTime: "2026-12-10T12:00:00.000+05:30",
      excludeEventId: "ev1",
      bookings,
    });
    assert.equal(excludedSelf.length, 0);
  });

  test("formatVenueBookingLabel masks foreign bookings strictly as Booked", () => {
    assert.equal(
      formatVenueBookingLabel({ isOwnClub: false, title: "Should Never Render" }),
      "Booked"
    );
    assert.equal(
      formatVenueBookingLabel({ isOwnClub: true, title: "Own Club Workshop" }),
      "Own Club Workshop"
    );
  });

  test("parseClubQuery and buildClubSearchParams sync status and page with URL", () => {
    const parsed = parseClubQuery(new URLSearchParams("status=rejected&page=3"));
    assert.deepEqual(parsed, { status: "rejected", page: 3 });

    const invalid = parseClubQuery(new URLSearchParams("status=bogus&page=-2"));
    assert.deepEqual(invalid, { status: "all", page: 1 });

    assert.equal(buildClubSearchParams({ status: "all", page: 1 }).toString(), "");
    assert.equal(
      buildClubSearchParams({ status: "pending", page: 2 }).toString(),
      "status=pending&page=2"
    );
  });

  test("validateClubEventForm enforces create rules and approved-edit whitelist", () => {
    const venues = [{ _id: "v1", name: "Hall 1", capacity: 100 }];
    const now = new Date("2026-12-01T10:00:00.000+05:30");

    const invalidSeat = validateClubEventForm(
      {
        title: "Test Event",
        category: "Workshop",
        venueId: "v1",
        startDate: "2026-12-10",
        startTime: "10:00",
        endDate: "2026-12-10",
        endTime: "12:00",
        deadlineDate: "2026-12-10",
        deadlineTime: "09:00",
        seatLimit: 150,
      },
      { mode: "create", venues, now }
    );
    assert.equal(invalidSeat.valid, false);
    assert.match(invalidSeat.error, /exceed venue capacity/);

    // Approved edit returns only allowed fields (no venueId, startTime, endTime, activityCategoryId)
    const approvedEdit = validateClubEventForm(
      {
        title: "Updated Title",
        description: "Updated desc",
        category: "Workshop",
        venueId: "v1",
        seatLimit: 50,
        posterUrl: "https://example.com/poster.png",
        skillsText: "React, Node.js",
      },
      { mode: "edit", status: "approved", venues, now }
    );
    assert.equal(approvedEdit.valid, true);
    assert.equal(approvedEdit.payload.venueId, undefined);
    assert.equal(approvedEdit.payload.startTime, undefined);
    assert.equal(approvedEdit.payload.registrationDeadline, undefined);
    assert.deepEqual(approvedEdit.payload.skillsTagged, ["React", "Node.js"]);
  });

  test("mapScanApiResult masks token tail and parses check-in window ISO timestamps into IST", () => {
    assert.equal(formatTokenLast4("abcdef123456"), "••••3456");

    const dup = mapScanApiResult({
      ok: false,
      err: { status: 409, data: { message: "Attendee has already been checked in" } },
      token: "tok-9999",
    });
    assert.equal(dup.kind, "already_checked_in");
    assert.equal(dup.tokenTail, "••••9999");

    const windowErr = mapScanApiResult({
      ok: false,
      err: {
        status: 400,
        data: {
          message:
            "Check-in is only allowed between 2026-12-10T04:30:00.000Z and 2026-12-10T08:30:00.000Z",
        },
      },
      token: "tok-abcd",
    });
    assert.equal(windowErr.kind, "outside_window");
    assert.match(windowErr.message, /IST/);

    // Unparseable dates fall back to server message verbatim
    const fallbackWindow = mapScanApiResult({
      ok: false,
      err: {
        status: 400,
        data: { message: "Check-in is only allowed between INVALID_A and INVALID_B" },
      },
      token: "tok-1111",
    });
    assert.equal(fallbackWindow.kind, "outside_window");
    assert.equal(
      fallbackWindow.message,
      "Check-in is only allowed between INVALID_A and INVALID_B"
    );
  });

  test("getPointsConfirmEligibility blocks unsaved roster edits and already credited events", () => {
    const baseEvent = {
      status: "approved",
      endTime: "2026-11-01T10:00:00.000Z",
      pointsStatus: "pending_event_end",
      activityCategorySnapshot: { categoryCode: "TECH" },
    };
    const now = new Date("2026-12-01T10:00:00.000Z");

    assert.equal(
      getPointsConfirmEligibility(baseEvent, { attendanceCount: 2, hasUnsavedChanges: true, now })
        .allowed,
      false
    );
    assert.equal(
      getPointsConfirmEligibility(baseEvent, { attendanceCount: 2, hasUnsavedChanges: false, now })
        .allowed,
      true
    );
    assert.equal(
      getPointsConfirmEligibility(
        { ...baseEvent, pointsStatus: "credited" },
        { attendanceCount: 2, hasUnsavedChanges: false, now }
      ).allowed,
      false
    );
  });
});
