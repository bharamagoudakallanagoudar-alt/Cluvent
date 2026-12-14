import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_CATEGORY_CAP,
  deriveCategoryProgress,
  getLedgerSourceLabel,
  getVolunteerHoursEvidence,
} from "./proctorPoints.js";

test("deriveCategoryProgress - uses snapshot caps and labels, sorted by points", () => {
  const ledger = [
    {
      categoryCode: "TECH",
      eventId: { activityCategorySnapshot: { categoryName: "Technical", categoryMaxPoints: 20 } },
    },
    {
      categoryCode: "CULTURE",
      eventId: { activityCategorySnapshot: { categoryName: "Cultural", categoryMaxPoints: 40 } },
    },
  ];

  const bars = deriveCategoryProgress({ TECH: 15, CULTURE: 40, OTHER: 4 }, ledger);

  assert.deepEqual(
    bars.map((bar) => ({ code: bar.code, points: bar.points, cap: bar.cap, percent: bar.percent })),
    [
      { code: "CULTURE", points: 40, cap: 40, percent: 100 },
      { code: "TECH", points: 15, cap: 20, percent: 75 },
      { code: "OTHER", points: 4, cap: DEFAULT_CATEGORY_CAP, percent: 20 },
    ]
  );
  assert.equal(bars[0].label, "Cultural");
  assert.equal(bars[2].label, "OTHER");
});

test("deriveCategoryProgress - defaults caps without snapshots and handles empty input", () => {
  const bars = deriveCategoryProgress({ TECH: 10 });
  assert.equal(bars[0].cap, DEFAULT_CATEGORY_CAP);
  assert.equal(bars[0].percent, 50);

  assert.deepEqual(deriveCategoryProgress(), []);
});

test("volunteer source helpers identify volunteer evidence without changing attendee rows", () => {
  const volunteer = { sourceType: "volunteer", hoursWorkedSnapshot: 2.5 };
  const attendee = { sourceType: "attendee", hoursWorkedSnapshot: null };

  assert.equal(getLedgerSourceLabel(volunteer), "Volunteer");
  assert.equal(getVolunteerHoursEvidence(volunteer), "2.5 hours worked");
  assert.equal(getLedgerSourceLabel(attendee), null);
  assert.equal(getVolunteerHoursEvidence(attendee), null);
  assert.equal(getVolunteerHoursEvidence({ sourceType: "volunteer", hoursWorkedSnapshot: null }), null);
});
