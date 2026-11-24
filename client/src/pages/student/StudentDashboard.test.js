/**
 * client/src/pages/student/StudentDashboard.test.js
 *
 * Pure node:test asserting the dashboard section contract:
 * - DASHBOARD_SECTION_ORDER array length, elements, and exact sequence.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { DASHBOARD_SECTION_ORDER } from "../../utils/dashboardConstants.js";

describe("StudentDashboard section order contract", () => {
  it("exports DASHBOARD_SECTION_ORDER with exactly 8 required sections", () => {
    assert.equal(Array.isArray(DASHBOARD_SECTION_ORDER), true);
    assert.equal(DASHBOARD_SECTION_ORDER.length, 8);
  });

  it("defines the exact section order: Calendar first, followed by all 7 dashboard sections", () => {
    const expected = [
      "section-calendar",
      "section-next-up",
      "section-joined-summary",
      "section-points-progress",
      "section-my-registrations",
      "section-your-trail",
      "section-suggested-events",
      "section-certificates",
    ];

    assert.deepEqual(DASHBOARD_SECTION_ORDER, expected);
  });

  it("contains unique testid strings without duplicates", () => {
    const unique = new Set(DASHBOARD_SECTION_ORDER);
    assert.equal(unique.size, DASHBOARD_SECTION_ORDER.length);
  });
});
