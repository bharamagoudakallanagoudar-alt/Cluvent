import test from "node:test";
import assert from "node:assert/strict";
import {
  formatUtcDateTime,
  escapeIcsText,
  foldIcsLine,
  buildIcs,
  buildGoogleCalendarUrl,
  resolveEventDates,
} from "./calendarLinks.js";

const encoder = new TextEncoder();

test("formatUtcDateTime - formats valid Date to YYYYMMDDTHHmmssZ", () => {
  const d = new Date("2026-11-20T10:00:00+05:30"); // 10:00 AM IST is 04:30:00 UTC
  assert.equal(formatUtcDateTime(d), "20261120T043000Z");
  assert.equal(formatUtcDateTime(new Date("invalid")), "");
});

test("resolveEventDates - start time handling and fallback", () => {
  // 1. Invalid start time
  assert.equal(resolveEventDates(null), null);
  assert.equal(resolveEventDates({ startTime: "bad-date" }), null);

  // 2. Missing endTime defaults to startTime + 2 hours
  const ev1 = { startTime: "2026-11-20T04:30:00.000Z" };
  const res1 = resolveEventDates(ev1);
  assert.ok(res1);
  assert.equal(res1.start.toISOString(), "2026-11-20T04:30:00.000Z");
  assert.equal(res1.end.toISOString(), "2026-11-20T06:30:00.000Z");

  // 3. Invalid endTime defaults to startTime + 2 hours
  const ev2 = { startTime: "2026-11-20T04:30:00.000Z", endTime: "not-a-date" };
  const res2 = resolveEventDates(ev2);
  assert.ok(res2);
  assert.equal(res2.end.toISOString(), "2026-11-20T06:30:00.000Z");

  // 4. Valid endTime is preserved
  const ev3 = { startTime: "2026-11-20T04:30:00.000Z", endTime: "2026-11-20T08:00:00.000Z" };
  const res3 = resolveEventDates(ev3);
  assert.ok(res3);
  assert.equal(res3.end.toISOString(), "2026-11-20T08:00:00.000Z");
});

test("escapeIcsText - backslash first, commas, semicolons, newlines, and control chars", () => {
  // Double-escape protection & backslash first
  const input = "Path C:\\test; item, 1\nLine 2\x00\x07";
  const escaped = escapeIcsText(input);
  // C:\test -> C:\\test, ; -> \;, , -> \,, \n -> \n, control chars stripped
  assert.equal(escaped, "Path C:\\\\test\\; item\\, 1\\nLine 2");

  // Already escaped-like input should have backslash escaped first: \n becomes \\n
  assert.equal(escapeIcsText("\\n"), "\\\\n");
});

test("foldIcsLine - 75 octet rule, exact 75 octets, and non-ASCII character boundary preservation", () => {
  // 1. Line under 75 octets: no folding
  const shortLine = "SUMMARY:Short line here";
  assert.equal(foldIcsLine(shortLine), shortLine);

  // 2. Exactly 75 octets: no folding
  const exact75 = "A".repeat(75);
  assert.equal(encoder.encode(exact75).length, 75);
  assert.equal(foldIcsLine(exact75), exact75);

  // 3. 76 octets: folds after 75 bytes, continuation line starts with 1 space
  const len76 = "A".repeat(76);
  const folded76 = foldIcsLine(len76);
  assert.equal(folded76, "A".repeat(75) + "\r\n " + "A");

  // Verify byte length of lines
  const lines76 = folded76.split("\r\n");
  assert.equal(encoder.encode(lines76[0]).length, 75);
  assert.equal(encoder.encode(lines76[1]).length, 2); // 1 space + 1 'A'

  // 4. Non-ASCII multi-byte folding: Ensure character is NEVER split across boundary
  // "€" is 3 bytes (0xE2, 0x82, 0xAC)
  // Fill 73 ASCII bytes, then add "€". If added, 73 + 3 = 76 (> 75), so "€" must fold to next line
  const prefix73 = "A".repeat(73);
  const withEuro = prefix73 + "€extra";
  const foldedEuro = foldIcsLine(withEuro);
  const euroLines = foldedEuro.split("\r\n");
  assert.equal(euroLines[0], prefix73);
  assert.equal(encoder.encode(euroLines[0]).length, 73);
  assert.ok(euroLines[1].startsWith(" €"));
  assert.ok(encoder.encode(euroLines[1]).length <= 75);
});

test("buildIcs - deterministic RFC 5545 generation with now, UID, UTC times, and crossing midnight", () => {
  const fixedNow = new Date("2026-11-15T12:00:00.000Z");

  // Crossing-midnight event: starts 20:00 IST (14:30 UTC Nov 20), ends 04:00 IST (22:30 UTC Nov 20)
  const event = {
    _id: "67890abcdef",
    title: "BMSCE Overnight AI Hackathon, 2026",
    clubName: "Protocol Club",
    venueName: "Dr. B.S. Narayan Memorial Hall",
    description: "An intensive overnight hackathon; bring your laptop, charger & enthusiasm.",
    startTime: "2026-11-20T14:30:00.000Z", // 20:00 IST
    endTime: "2026-11-20T22:30:00.000Z", // 04:00 IST next day
  };

  const ics = buildIcs(event, fixedNow);
  assert.ok(ics);

  // Validate CRLF line endings
  assert.ok(ics.includes("\r\n"));
  assert.ok(!ics.includes("\n\n")); // Every \n should be preceded by \r

  // Validate required headers and values
  assert.ok(ics.includes("BEGIN:VCALENDAR\r\n"));
  assert.ok(ics.includes("VERSION:2.0\r\n"));
  assert.ok(ics.includes("PRODID:-//Cluvent//Campus Event Calendar//EN\r\n"));
  assert.ok(ics.includes("UID:event-67890abcdef@cluvent\r\n"));
  assert.ok(ics.includes("DTSTAMP:20261115T120000Z\r\n"));
  assert.ok(ics.includes("DTSTART:20261120T143000Z\r\n"));
  assert.ok(ics.includes("DTEND:20261120T223000Z\r\n"));
  assert.ok(ics.includes("STATUS:CONFIRMED\r\n"));
  assert.ok(ics.includes("END:VEVENT\r\n"));
  assert.ok(ics.includes("END:VCALENDAR\r\n"));

  // No personal data or tokens in ics
  assert.ok(!ics.includes("token"));
  assert.ok(!ics.includes("student"));
  assert.ok(!ics.includes("qr"));

  // Check invalid startTime returns null
  assert.equal(buildIcs({ startTime: "invalid" }, fixedNow), null);
});

test("buildGoogleCalendarUrl - parameter encoding and URL construction", () => {
  const event = {
    title: "Web3 & AI Workshop: Hands-on",
    clubName: "Protocol Club",
    venueName: "Library Seminar Hall, BMSCE",
    description: "Learn smart contracts & agents. Free entry!",
    startTime: "2026-11-20T04:30:00.000Z", // 10:00 AM IST
    endTime: "2026-11-20T07:30:00.000Z", // 01:00 PM IST
  };

  const url = buildGoogleCalendarUrl(event);
  assert.ok(url);
  assert.ok(url.startsWith("https://calendar.google.com/calendar/render?"));

  const parsed = new URL(url);
  assert.equal(parsed.searchParams.get("action"), "TEMPLATE");
  assert.equal(parsed.searchParams.get("text"), "Web3 & AI Workshop: Hands-on");
  assert.equal(parsed.searchParams.get("dates"), "20261120T043000Z/20261120T073000Z");
  assert.equal(parsed.searchParams.get("location"), "Library Seminar Hall, BMSCE");
  assert.ok(parsed.searchParams.get("details").includes("Protocol Club presents:"));

  // Invalid start time returns null
  assert.equal(buildGoogleCalendarUrl({ startTime: "invalid" }), null);
});
