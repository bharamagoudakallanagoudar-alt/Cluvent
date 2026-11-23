import test from "node:test";
import assert from "node:assert/strict";
import {
  isValidCalendarDate,
  isValidMonthParam,
  getAdjacentDays,
  findNextEventDate,
} from "./calendarNavigation.js";
import { getCategoryTheme, getCategoryChipClass } from "./categories.js";

test("isValidCalendarDate - validates real calendar dates and rejects invalid ones", () => {
  // Valid dates
  assert.equal(isValidCalendarDate("2026-11-25"), true);
  assert.equal(isValidCalendarDate("2024-02-29"), true); // Leap year
  assert.equal(isValidCalendarDate("2026-12-31"), true);

  // Invalid formats
  assert.equal(isValidCalendarDate("2026-1-1"), false);
  assert.equal(isValidCalendarDate("2026/11/25"), false);
  assert.equal(isValidCalendarDate("invalid"), false);
  assert.equal(isValidCalendarDate(""), false);
  assert.equal(isValidCalendarDate(null), false);

  // Non-existent calendar dates
  assert.equal(isValidCalendarDate("2025-02-29"), false); // 2025 is not leap
  assert.equal(isValidCalendarDate("2026-04-31"), false); // April has 30 days
  assert.equal(isValidCalendarDate("2026-02-30"), false);
  assert.equal(isValidCalendarDate("2026-13-01"), false); // Month 13
  assert.equal(isValidCalendarDate("2026-00-10"), false); // Month 0
});

test("isValidMonthParam - validates month format and window bounds (-24 to +12 months)", () => {
  const refDate = new Date("2026-11-15T12:00:00.000Z");

  // Valid months
  assert.equal(isValidMonthParam("2026-11", refDate), true);
  assert.equal(isValidMonthParam("2024-11", refDate), true); // -24 months
  assert.equal(isValidMonthParam("2027-11", refDate), true); // +12 months

  // Invalid formats
  assert.equal(isValidMonthParam("2026-1", refDate), false);
  assert.equal(isValidMonthParam("2026-13", refDate), false);
  assert.equal(isValidMonthParam("not-a-month", refDate), false);

  // Out of window bounds
  assert.equal(isValidMonthParam("2024-10", refDate), false); // -25 months
  assert.equal(isValidMonthParam("2027-12", refDate), false); // +13 months
});

test("getAdjacentDays - computes adjacent dates across boundaries", () => {
  // Regular day
  const regular = getAdjacentDays("2026-11-15");
  assert.equal(regular.prevDate, "2026-11-14");
  assert.equal(regular.nextDate, "2026-11-16");

  // Month boundary
  const monthBoundary = getAdjacentDays("2026-11-01");
  assert.equal(monthBoundary.prevDate, "2026-10-31");
  assert.equal(monthBoundary.nextDate, "2026-11-02");

  // Year boundary
  const yearBoundary = getAdjacentDays("2026-12-31");
  assert.equal(yearBoundary.prevDate, "2026-12-30");
  assert.equal(yearBoundary.nextDate, "2027-01-01");

  // Leap February transition
  const leapBoundary = getAdjacentDays("2024-03-01");
  assert.equal(leapBoundary.prevDate, "2024-02-29");

  const nonLeapBoundary = getAdjacentDays("2025-03-01");
  assert.equal(nonLeapBoundary.prevDate, "2025-02-28");

  // Invalid input returns nulls
  assert.deepEqual(getAdjacentDays("invalid-date"), { prevDate: null, nextDate: null });
});

test("findNextEventDate - finds earliest future event date or null", () => {
  const events = [
    { startTime: "2026-11-20T10:00:00.000Z" },
    { startTime: "2026-11-25T04:30:00.000Z" },
    { startTime: "2026-11-28T09:00:00.000Z" },
  ];

  // Looking after Nov 20 -> should find Nov 25
  assert.equal(findNextEventDate("2026-11-20", events), "2026-11-25");

  // Looking after Nov 25 -> should find Nov 28
  assert.equal(findNextEventDate("2026-11-25", events), "2026-11-28");

  // Looking after Nov 28 -> no further event
  assert.equal(findNextEventDate("2026-11-28", events), null);

  // Empty events list -> returns null
  assert.equal(findNextEventDate("2026-11-20", []), null);
});

test("getCategoryTheme - maps 7 categories and falls back to General for unknown", () => {
  assert.equal(getCategoryTheme("Technical").name, "Technical");
  assert.equal(getCategoryTheme("Workshop").name, "Workshop");
  assert.equal(getCategoryTheme("Hackathon").name, "Hackathon");
  assert.equal(getCategoryTheme("Cultural").name, "Cultural");
  assert.equal(getCategoryTheme("Sports").name, "Sports");
  assert.equal(getCategoryTheme("Social").name, "Social");
  assert.equal(getCategoryTheme("General").name, "General");

  // Requirement 7: Fallback to General for unknown category
  const unknownTheme = getCategoryTheme("Cosmic Robotics");
  assert.equal(unknownTheme.name, "General");
  assert.equal(unknownTheme.chipClass, "chip-general");

  const nullTheme = getCategoryTheme(null);
  assert.equal(nullTheme.name, "General");
  assert.equal(nullTheme.chipClass, "chip-general");

  // Category chip class fallback
  assert.equal(getCategoryChipClass("Technical"), "chip-technical");
  assert.equal(getCategoryChipClass("Unknown"), "chip-general");
});
