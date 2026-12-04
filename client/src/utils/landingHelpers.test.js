import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  shouldUseClubsMarquee,
  formatLandingStatValue,
  normalizePublicStats,
  normalizePublicClubs,
} from "./landingHelpers.js";

describe("landingHelpers", () => {
  it("enables clubs marquee only when 4 or more clubs are present", () => {
    assert.equal(shouldUseClubsMarquee(null), false);
    assert.equal(shouldUseClubsMarquee([]), false);
    assert.equal(shouldUseClubsMarquee([{ name: "A" }, { name: "B" }, { name: "C" }]), false);
    assert.equal(
      shouldUseClubsMarquee([{ name: "A" }, { name: "B" }, { name: "C" }, { name: "D" }]),
      true
    );
  });

  it("formats stat numbers cleanly and returns em dash on missing or invalid values", () => {
    assert.equal(formatLandingStatValue(null), "—");
    assert.equal(formatLandingStatValue(undefined), "—");
    assert.equal(formatLandingStatValue(-1), "—");
    assert.equal(formatLandingStatValue(NaN), "—");
    assert.equal(formatLandingStatValue(0), "0");
    assert.equal(formatLandingStatValue(42), "42");
  });

  it("normalizes /api/public/stats payloads safely", () => {
    assert.equal(normalizePublicStats(null), null);
    assert.deepEqual(
      normalizePublicStats({
        upcomingEvents: 4,
        clubs: 12,
        registrations: 280,
        certificatesIssued: 145,
      }),
      {
        upcomingEvents: 4,
        clubs: 12,
        registrations: 280,
        certificatesIssued: 145,
      }
    );
    assert.deepEqual(
      normalizePublicStats({
        upcomingEvents: "bad",
        clubs: 3,
      }),
      {
        upcomingEvents: null,
        clubs: 3,
        registrations: null,
        certificatesIssued: null,
      }
    );
  });

  it("normalizes clubs without keeping personal lead fields and caps cleanly", () => {
    const normalized = normalizePublicClubs([
      {
        id: "c1",
        name: "  Robotics Club  ",
        logo: "https://example.com/logo.png",
        description: "Autonomous bots",
        leadId: "secret-user-id",
        leadName: "Secret Person",
      },
      { id: "empty", name: "   " },
    ]);

    assert.equal(normalized.length, 1);
    assert.deepEqual(normalized[0], {
      id: "c1",
      name: "Robotics Club",
      logo: "https://example.com/logo.png",
      description: "Autonomous bots",
    });
    assert.equal("leadId" in normalized[0], false);
    assert.equal("leadName" in normalized[0], false);
  });
});
