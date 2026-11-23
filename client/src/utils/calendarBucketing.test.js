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
} from "./calendarBucketing.js";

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
