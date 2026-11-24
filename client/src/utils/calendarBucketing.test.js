import test from "node:test";
import assert from "node:assert/strict";
import {
  generateMonthGrid,
  bucketEventsByIstDay,
  getIstDateKey,
  getIstDateParts,
  isMonthInAllowedWindow,
  formatIstMonthTitle,
  WEEKDAYS,
  countUniqueEventsInMonth,
  countUniqueRegisteredInMonth,
  getIstRelativeDayLabel,
  computeTimelineRange,
  processDayTimelineEvents,
  getNearbyEvents,
  resolveEventMeta,
  formatEventScheduleText,
  formatIstChipTime,
} from "./calendarBucketing.js";
import { resolveCategoryDotVar } from "./categories.js";

test("WEEKDAYS - starts on Sunday", () => {
  assert.equal(WEEKDAYS[0], "Sun");
  assert.equal(WEEKDAYS.length, 7);
});

test("generateMonthGrid - always returns exactly 42 cells (6 rows x 7 cols)", () => {
  const monthsToTest = [
    { year: 2026, month: 11 }, // Nov 2026 (30 days, starts Sun)
    { year: 2025, month: 2 },  // Feb 2025 (28 days, non-leap, starts Sat)
    { year: 2024, month: 2 },  // Feb 2024 (29 days, leap year, starts Thu)
    { year: 2026, month: 12 }, // Dec 2026 (31 days, starts Tue)
  ];

  for (const { year, month } of monthsToTest) {
    const grid = generateMonthGrid(year, month);
    assert.equal(grid.length, 42, `Grid for ${year}-${month} must have 42 cells`);

    // Verify cell structure
    const firstCell = grid[0];
    assert.ok(firstCell.dateStr);
    assert.ok(typeof firstCell.dayNumber === "number");
    assert.ok(typeof firstCell.isCurrentMonth === "boolean");
    assert.ok(typeof firstCell.isToday === "boolean");
    assert.ok(typeof firstCell.dayOfWeek === "number");
  }
});

test("generateMonthGrid - leap February vs non-leap February day counts", () => {
  // Feb 2024 is a leap year: 29 days
  const feb2024 = generateMonthGrid(2024, 2);
  const currentMonthDays2024 = feb2024.filter((c) => c.isCurrentMonth);
  assert.equal(currentMonthDays2024.length, 29);

  // Feb 2025 is not a leap year: 28 days
  const feb2025 = generateMonthGrid(2025, 2);
  const currentMonthDays2025 = feb2025.filter((c) => c.isCurrentMonth);
  assert.equal(currentMonthDays2025.length, 28);
});

test("generateMonthGrid - correctly marks today in IST", () => {
  const refDate = new Date("2026-11-20T10:00:00.000Z"); // Nov 20 in IST
  const grid = generateMonthGrid(2026, 11, refDate);
  const todayCell = grid.find((c) => c.isToday);
  assert.ok(todayCell, "Should have one cell marked as isToday");
  assert.equal(todayCell.dateStr, "2026-11-20");
  assert.equal(todayCell.isCurrentMonth, true);
});

test("IST rollover - 20:00 UTC maps to 01:30 IST next day", () => {
  // Nov 14 at 20:00:00 UTC is Nov 15 at 01:30:00 IST (+05:30)
  const utcDate = new Date("2026-11-14T20:00:00.000Z");
  const key = getIstDateKey(utcDate);
  assert.equal(key, "2026-11-15");

  const parts = getIstDateParts(utcDate);
  assert.equal(parts.year, 2026);
  assert.equal(parts.month, 11);
  assert.equal(parts.day, 15);
});

test("bucketEventsByIstDay - multi-day event spanning midnight appears on both days", () => {
  // Starts Nov 14 14:30 IST (= 09:00:00Z) and ends Nov 15 02:30 IST (= 21:00:00Z on Nov 14)
  const event = {
    id: "multi-1",
    title: "Overnight Hackathon",
    startTime: "2026-11-14T09:00:00.000Z",
    endTime: "2026-11-14T21:00:00.000Z",
  };

  const buckets = bucketEventsByIstDay([event]);
  assert.ok(buckets["2026-11-14"], "Should appear on Nov 14");
  assert.ok(buckets["2026-11-15"], "Should appear on Nov 15");
  assert.equal(buckets["2026-11-14"][0].id, "multi-1");
  assert.equal(buckets["2026-11-15"][0].id, "multi-1");
});

test("bucketEventsByIstDay - event ending at 23:30 IST stays on single date", () => {
  // Starts Nov 14 20:00 IST (= 14:30Z) and ends Nov 14 23:30 IST (= 18:00Z)
  const event = {
    id: "single-1",
    title: "Evening Concert",
    startTime: "2026-11-14T14:30:00.000Z",
    endTime: "2026-11-14T18:00:00.000Z",
  };

  const buckets = bucketEventsByIstDay([event]);
  assert.ok(buckets["2026-11-14"]);
  assert.equal(buckets["2026-11-14"].length, 1);
  assert.equal(buckets["2026-11-15"], undefined, "Should not appear on Nov 15");
});

test("bucketEventsByIstDay - month boundary event spanning Oct 31 to Nov 1", () => {
  // Starts Oct 31 22:00 IST (= 16:30Z) and ends Nov 1 04:00 IST (= Oct 31 22:30Z)
  const event = {
    id: "boundary-1",
    title: "Halloween Overnight",
    startTime: "2026-10-31T16:30:00.000Z",
    endTime: "2026-10-31T22:30:00.000Z",
  };

  const buckets = bucketEventsByIstDay([event]);
  assert.ok(buckets["2026-10-31"], "Should appear on Oct 31");
  assert.ok(buckets["2026-11-01"], "Should appear on Nov 1");
});

test("isMonthInAllowedWindow - handles window boundaries (-24 to +12 months)", () => {
  const refDate = new Date("2026-11-15T12:00:00.000Z"); // Nov 2026
  assert.equal(isMonthInAllowedWindow(2026, 11, refDate), true);
  assert.equal(isMonthInAllowedWindow(2024, 11, refDate), true);  // -24 months
  assert.equal(isMonthInAllowedWindow(2024, 10, refDate), false); // -25 months
  assert.equal(isMonthInAllowedWindow(2027, 11, refDate), true);  // +12 months
  assert.equal(isMonthInAllowedWindow(2027, 12, refDate), false); // +13 months
});

test("formatIstMonthTitle - returns friendly month title", () => {
  const title = formatIstMonthTitle(2026, 11);
  assert.ok(title.includes("November") && title.includes("2026"));
});

test("countUniqueEventsInMonth & countUniqueRegisteredInMonth - deduplicates multi-day events", () => {
  const events = [
    {
      id: "ev-multi",
      title: "2-Day Hackathon",
      startTime: "2026-11-15T03:30:00.000Z", // Nov 15 09:00 IST
      endTime: "2026-11-16T12:30:00.000Z",   // Nov 16 18:00 IST
    },
    {
      id: "ev-single",
      title: "Workshop",
      startTime: "2026-11-20T04:30:00.000Z",
      endTime: "2026-11-20T07:30:00.000Z",
    },
    {
      id: "ev-dec",
      title: "December Event",
      startTime: "2026-12-05T04:30:00.000Z",
    },
  ];

  // ev-multi spans Nov 15 and Nov 16 (2 days), but must count as 1 unique event
  const count = countUniqueEventsInMonth(events, 2026, 11);
  assert.equal(count, 2, "Must count exactly 2 unique November events");

  const regSet = new Set(["ev-multi"]);
  const regCount = countUniqueRegisteredInMonth(events, 2026, 11, regSet);
  assert.equal(regCount, 1, "Must count exactly 1 unique registered event");
});

test("getIstRelativeDayLabel - strictly evaluates in Asia/Kolkata near midnight", () => {
  // Nov 20, 2026 at 23:55:00 IST = 18:25:00 UTC
  const lateNightNov20 = new Date("2026-11-20T18:25:00.000Z");
  assert.equal(getIstRelativeDayLabel("2026-11-20", lateNightNov20), "TODAY");
  assert.equal(getIstRelativeDayLabel("2026-11-21", lateNightNov20), "TOMORROW");
  assert.equal(getIstRelativeDayLabel("2026-11-23", lateNightNov20), "IN 3 DAYS");

  // 15 minutes later: Nov 21, 2026 at 00:10:00 IST = 18:40:00 UTC
  const earlyMorningNov21 = new Date("2026-11-20T18:40:00.000Z");
  assert.equal(getIstRelativeDayLabel("2026-11-20", earlyMorningNov21), "PAST");
  assert.equal(getIstRelativeDayLabel("2026-11-21", earlyMorningNov21), "TODAY");
  assert.equal(getIstRelativeDayLabel("2026-11-22", earlyMorningNov21), "TOMORROW");
});

test("computeTimelineRange & processDayTimelineEvents - dynamic range and midnight crossing", () => {
  const overnightEvent = {
    id: "overnight-1",
    title: "All Night Code Sprint",
    startTime: "2026-11-20T09:00:00.000Z", // 14:30 IST
    endTime: "2026-11-20T21:00:00.000Z",   // 02:30 IST next day (Nov 21)
  };

  // On day 1 (Nov 20): clips at 24:00 with continuesNextDay: true
  const day1Events = processDayTimelineEvents([overnightEvent], "2026-11-20");
  assert.equal(day1Events[0].displayStartDecimal, 14.5);
  assert.equal(day1Events[0].displayEndDecimal, 24);
  assert.equal(day1Events[0].continuesNextDay, true);
  assert.equal(day1Events[0].startedPreviousDay, false);

  // On day 2 (Nov 21): starts at 00:00 with startedPreviousDay: true
  const day2Events = processDayTimelineEvents([overnightEvent], "2026-11-21");
  assert.equal(day2Events[0].displayStartDecimal, 0);
  assert.equal(day2Events[0].displayEndDecimal, 2.5);
  assert.equal(day2Events[0].continuesNextDay, false);
  assert.equal(day2Events[0].startedPreviousDay, true);

  // Range computation expands to accommodate
  const range = computeTimelineRange(day1Events);
  assert.ok(range.startHour <= 8);
  assert.ok(range.endHour >= 24);
});

test("getNearbyEvents - filters events within +/- 3 days excluding target date", () => {
  const events = [
    { id: "e1", startTime: "2026-11-18T05:00:00.000Z" }, // Nov 18 (-2 days)
    { id: "e2", startTime: "2026-11-20T05:00:00.000Z" }, // Nov 20 (target)
    { id: "e3", startTime: "2026-11-22T05:00:00.000Z" }, // Nov 22 (+2 days)
    { id: "e4", startTime: "2026-11-26T05:00:00.000Z" }, // Nov 26 (+6 days)
  ];

  const nearby = getNearbyEvents(events, "2026-11-20", 3);
  const ids = nearby.map((e) => e.id);
  assert.ok(ids.includes("e1"));
  assert.ok(ids.includes("e3"));
  assert.ok(!ids.includes("e2"), "Target day event should be excluded");
  assert.ok(!ids.includes("e4"), "Out of range event should be excluded");
});

test("formatEventScheduleText - formats schedule as a safe string without bare objects", () => {
  // Same day event
  const sameDay = {
    startTime: "2026-11-12T04:30:00.000Z", // 10:00 AM IST
    endTime: "2026-11-12T07:30:00.000Z",   // 01:00 PM IST
  };
  const textSameDay = formatEventScheduleText(sameDay);
  assert.equal(typeof textSameDay, "string");
  assert.ok(textSameDay.includes("12 Nov"));
  assert.ok(textSameDay.includes("10:00 am - 01:00 pm"));

  // Overnight / multi-day event
  const multiDay = {
    startTime: "2026-11-15T03:30:00.000Z", // Nov 15 09:00 AM IST
    endTime: "2026-11-16T03:30:00.000Z",   // Nov 16 09:00 AM IST
  };
  const textMultiDay = formatEventScheduleText(multiDay);
  assert.equal(typeof textMultiDay, "string");
  assert.ok(textMultiDay.includes("ends"));

  // Missing endTime
  const noEnd = {
    startTime: "2026-11-20T04:30:00.000Z",
  };
  const textNoEnd = formatEventScheduleText(noEnd);
  assert.equal(typeof textNoEnd, "string");
  assert.ok(textNoEnd.includes("10:00 am"));

  // Null / undefined / invalid
  assert.equal(formatEventScheduleText(null), "Date TBA • Time TBA");
  assert.equal(formatEventScheduleText({}), "Upcoming • Time TBA");
});

test("resolveEventMeta - null-safe handling of venue, club, endTime, seats, points", () => {
  // 1. Populated venueId and clubId objects
  const eventWithObjects = {
    title: "AI Workshop",
    venueId: { name: "Audi 2 Ground Floor" },
    clubId: { name: "Developer Club" },
    startTime: "2026-11-12T04:30:00.000Z",
    endTime: "2026-11-12T07:30:00.000Z",
    seatsLeft: 10,
    activityPoints: 5,
  };
  const meta1 = resolveEventMeta(eventWithObjects);
  assert.equal(meta1.venueName, "Audi 2 Ground Floor");
  assert.equal(meta1.clubName, "Developer Club");
  assert.equal(meta1.hasSeats, true);
  assert.equal(meta1.isFull, false);
  assert.equal(meta1.activityPoints, 5);
  assert.equal(typeof meta1.scheduleText, "string");

  // 2. String venue, string club, full event (0 seats)
  const eventWithStrings = {
    title: "Badminton Open",
    venue: "Indoor Stadium",
    club: "Sports Club",
    startTime: "2026-11-12T04:30:00.000Z",
    seatsLeft: 0,
    activityPoints: "not-a-number",
  };
  const meta2 = resolveEventMeta(eventWithStrings);
  assert.equal(meta2.venueName, "Indoor Stadium");
  assert.equal(meta2.clubName, "Sports Club");
  assert.equal(meta2.hasSeats, true);
  assert.equal(meta2.isFull, true);
  assert.equal(meta2.activityPoints, 0, "Non-number activity points should fall back to 0");

  // 3. Null venue, null club, missing endTime, open enrollment
  const eventNulls = {
    title: "Open Hack Space",
    venueId: null,
    venueName: null,
    clubId: null,
    clubName: null,
    startTime: "2026-11-12T04:30:00.000Z",
    endTime: null,
    seatsLeft: undefined,
  };
  const meta3 = resolveEventMeta(eventNulls);
  assert.equal(meta3.venueName, "Campus Venue", "Should fall back to Campus Venue");
  assert.equal(meta3.clubName, "BMSCE Club", "Should fall back to BMSCE Club");
  assert.equal(meta3.hasSeats, false);
  assert.equal(meta3.isFull, false);

  // 4. Null / undefined event
  const metaNull = resolveEventMeta(null);
  assert.equal(metaNull.venueName, "Campus Venue");
  assert.equal(metaNull.clubName, "BMSCE Club");
  assert.equal(metaNull.scheduleText, "Schedule TBA");
  assert.equal(metaNull.hasSeats, false);
});

test("formatIstChipTime - formats time range strictly in Asia/Kolkata with IST suffix", () => {
  // 1. Single start time
  const single = formatIstChipTime("2026-11-12T04:30:00.000Z"); // 10:00 AM IST
  assert.equal(single, "10:00 AM IST");

  // 2. Start and end time range
  const range = formatIstChipTime(
    "2026-11-12T04:30:00.000Z", // 10:00 AM IST
    "2026-11-12T06:30:00.000Z"  // 12:00 PM IST
  );
  assert.equal(range, "10:00 AM - 12:00 PM IST");

  // 3. Same start and end time
  const same = formatIstChipTime(
    "2026-11-12T04:30:00.000Z",
    "2026-11-12T04:30:00.000Z"
  );
  assert.equal(same, "10:00 AM IST");

  // 4. Null/missing startTime
  assert.equal(formatIstChipTime(null), "");
  assert.equal(formatIstChipTime("invalid-date"), "");
});

test("resolveCategoryDotVar - safely normalizes bare and wrapped CSS variables", () => {
  assert.equal(resolveCategoryDotVar("--cat-tech-dot"), "var(--cat-tech-dot)");
  assert.equal(resolveCategoryDotVar("var(--cat-tech-dot)"), "var(--cat-tech-dot)");
  assert.equal(resolveCategoryDotVar({ dotVar: "--cat-workshop-dot" }), "var(--cat-workshop-dot)");
  assert.equal(resolveCategoryDotVar({ cssVar: "var(--cat-hackathon-dot)" }), "var(--cat-hackathon-dot)");
  assert.equal(resolveCategoryDotVar(null), "var(--cat-general-dot)");
});

test("countUniqueEventsInMonth - handles events without id but with _id or title fallback", () => {
  const events = [
    { _id: "mongo1", title: "Event A", startTime: "2026-11-10T04:30:00.000Z" },
    { title: "Event B", startTime: "2026-11-12T04:30:00.000Z" }, // no id or _id
    { title: "Event B", startTime: "2026-11-12T04:30:00.000Z" }, // duplicate of B
  ];
  const count = countUniqueEventsInMonth(events, 2026, 11);
  assert.equal(count, 2, "Should count 2 unique events despite missing id field");
});
