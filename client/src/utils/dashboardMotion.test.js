import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  shouldAnimateMotion,
  shouldRunFirstMountCountUp,
  clampStaggerIndex,
} from "./dashboardMotion.js";

describe("dashboardMotion", () => {
  it("disables motion when reduced-motion is set or IntersectionObserver is missing", () => {
    assert.equal(shouldAnimateMotion(null), false);
    assert.equal(shouldAnimateMotion({}), false);
    assert.equal(
      shouldAnimateMotion({
        IntersectionObserver: function IO() {},
        matchMedia: () => ({ matches: true }),
      }),
      false
    );
    assert.equal(
      shouldAnimateMotion({
        IntersectionObserver: function IO() {},
        matchMedia: () => ({ matches: false }),
      }),
      true
    );
  });

  it("triggers count-up only on first finite non-loading mount", () => {
    assert.equal(
      shouldRunFirstMountCountUp({ hasAnimated: false, loading: true, value: 12 }),
      false
    );
    assert.equal(
      shouldRunFirstMountCountUp({ hasAnimated: false, loading: false, value: null }),
      false
    );
    assert.equal(
      shouldRunFirstMountCountUp({ hasAnimated: false, loading: false, value: 15 }),
      true
    );
    assert.equal(
      shouldRunFirstMountCountUp({ hasAnimated: true, loading: false, value: 20 }),
      false
    );
  });

  it("clamps stagger index cleanly within [0, maxIndex]", () => {
    assert.equal(clampStaggerIndex(-2), 0);
    assert.equal(clampStaggerIndex(2.8), 2);
    assert.equal(clampStaggerIndex(14), 6);
  });
});
