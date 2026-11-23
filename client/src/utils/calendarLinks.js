/**
 * client/src/utils/calendarLinks.js
 *
 * Helper functions for generating RFC 5545 iCalendar (.ics) files and Google Calendar URLs.
 *
 * Rules:
 * - Deterministic: buildIcs takes an optional `now` Date parameter for DTSTAMP (defaults to new Date()).
 * - UTC date formatting: YYYYMMDDTHHmmssZ.
 * - Missing/invalid endTime: defaults to startTime + 2 hours.
 * - Invalid startTime: returns null.
 * - UID format: event-<id>@cluvent
 * - CRLF (\r\n) line endings.
 * - Escaping: backslash first (\\), then semicolon (\;), comma (\,), newlines (\n).
 * - Control characters (ASCII 0-31 except \t, \r, \n) are stripped.
 * - Line folding: folds at <= 75 octets (UTF-8 bytes). Never split multi-byte characters.
 *   Continuation lines start with a single space (' '), which counts towards the 75 octets.
 * - Zero personal data and no QR token in the outputs.
 */

const encoder = new TextEncoder();

/**
 * Formats a Date object to RFC 5545 UTC timestamp format (YYYYMMDDTHHmmssZ).
 * @param {Date} date
 * @returns {string}
 */
export function formatUtcDateTime(date) {
  if (!(date instanceof Date) || isNaN(date.getTime())) {
    return "";
  }
  const pad = (n) => String(n).padStart(2, "0");
  const year = date.getUTCFullYear();
  const month = pad(date.getUTCMonth() + 1);
  const day = pad(date.getUTCDate());
  const hours = pad(date.getUTCHours());
  const minutes = pad(date.getUTCMinutes());
  const seconds = pad(date.getUTCSeconds());
  return `${year}${month}${day}T${hours}${minutes}${seconds}Z`;
}

/**
 * Strips control characters (except tab, cr, lf) and escapes RFC 5545 special chars:
 * Backslash first (\\ -> \\\\), then semicolon (\;), comma (\,), newlines (\n).
 * @param {string} str
 * @returns {string}
 */
export function escapeIcsText(str) {
  if (typeof str !== "string") return "";
  // 1. Strip ASCII control characters 0-31 except \t, \n, \r, plus ASCII 127
  // eslint-disable-next-line no-control-regex
  let cleaned = str.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "");

  // 2. Normalize newlines to \n
  cleaned = cleaned.replace(/\r\n|\r|\n/g, "\n");

  // 3. Escape backslash FIRST, then semicolon, comma, and newline
  return cleaned
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\n/g, "\\n");
}

/**
 * Folds a single iCalendar line so that no line exceeds 75 octets (bytes).
 * Folds on UTF-8 character boundaries (never splits a multi-byte character).
 * Continuation lines start with one space (" "), and that space counts toward the 75 octets.
 *
 * @param {string} line A line without \r\n
 * @returns {string} Folded line with \r\n and continuation spaces
 */
export function foldIcsLine(line) {
  if (typeof line !== "string" || !line) return "";

  const chars = Array.from(line); // Splits into code points, preserving multi-byte/surrogate pairs
  let result = "";
  let currentLine = "";
  let currentBytes = 0;
  let isFirstLine = true;

  for (let i = 0; i < chars.length; i++) {
    const char = chars[i];
    const charBytes = encoder.encode(char).length;
    const maxBytes = isFirstLine ? 75 : 74; // For continuation lines, leading space takes 1 byte (1 + 74 = 75)

    if (currentBytes + charBytes > maxBytes && currentBytes > 0) {
      if (isFirstLine) {
        result += currentLine + "\r\n";
        isFirstLine = false;
      } else {
        result += " " + currentLine + "\r\n";
      }
      currentLine = char;
      currentBytes = charBytes;
    } else {
      currentLine += char;
      currentBytes += charBytes;
    }
  }

  if (currentLine.length > 0 || isFirstLine) {
    if (isFirstLine) {
      result += currentLine;
    } else {
      result += " " + currentLine;
    }
  }

  return result;
}

/**
 * Resolves start and end Date objects for an event.
 * If startTime is invalid, returns null.
 * If endTime is missing or invalid, defaults to startTime + 2 hours.
 * @param {object} event
 * @returns {{ start: Date, end: Date } | null}
 */
export function resolveEventDates(event) {
  if (!event || !event.startTime) return null;
  const start = new Date(event.startTime);
  if (isNaN(start.getTime())) return null;

  let end = event.endTime ? new Date(event.endTime) : null;
  if (!end || isNaN(end.getTime())) {
    end = new Date(start.getTime() + 2 * 60 * 60 * 1000);
  }

  return { start, end };
}

/**
 * Builds RFC 5545 VCALENDAR string for an event.
 * @param {object} event
 * @param {Date} [now]
 * @returns {string | null} RFC 5545 string or null if invalid startTime
 */
export function buildIcs(event, now = new Date()) {
  const dates = resolveEventDates(event);
  if (!dates) return null;

  const eventId = event._id ?? event.id ?? "event";
  const uid = `event-${eventId}@cluvent`;
  const dtStamp = formatUtcDateTime(now);
  const dtStart = formatUtcDateTime(dates.start);
  const dtEnd = formatUtcDateTime(dates.end);

  const title = event.title ? String(event.title) : "Cluvent Campus Event";
  const clubName = event.clubName || event.clubId?.name || "BMSCE Club";
  const venueName = event.venueName || event.venueId?.name || "Campus Venue";
  const descriptionText = event.shortDescription || event.description || "";
  const fullDescription = descriptionText
    ? `${clubName} presents: ${title}\n\n${descriptionText}`
    : `${clubName} presents: ${title}`;

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Cluvent//Campus Event Calendar//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${uid}`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART:${dtStart}`,
    `DTEND:${dtEnd}`,
    `SUMMARY:${escapeIcsText(title)}`,
    `DESCRIPTION:${escapeIcsText(fullDescription)}`,
    `LOCATION:${escapeIcsText(venueName)}`,
    "STATUS:CONFIRMED",
    "END:VEVENT",
    "END:VCALENDAR",
  ];

  // Fold every line and join with CRLF
  const foldedLines = lines.map((line) => foldIcsLine(line));
  return foldedLines.join("\r\n") + "\r\n";
}

/**
 * Builds Google Calendar web template URL.
 * https://calendar.google.com/calendar/render?action=TEMPLATE
 * @param {object} event
 * @returns {string | null}
 */
export function buildGoogleCalendarUrl(event) {
  const dates = resolveEventDates(event);
  if (!dates) return null;

  const startUtc = formatUtcDateTime(dates.start);
  const endUtc = formatUtcDateTime(dates.end);

  const title = event.title ? String(event.title) : "Cluvent Campus Event";
  const clubName = event.clubName || event.clubId?.name || "BMSCE Club";
  const venueName = event.venueName || event.venueId?.name || "Campus Venue";
  const descriptionText = event.shortDescription || event.description || "";
  const fullDescription = descriptionText
    ? `${clubName} presents: ${title}\n\n${descriptionText}`
    : `${clubName} presents: ${title}`;

  const params = new URLSearchParams();
  params.set("action", "TEMPLATE");
  params.set("text", title);
  params.set("dates", `${startUtc}/${endUtc}`);
  params.set("details", fullDescription);
  params.set("location", venueName);

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

/**
 * Triggers browser download of an .ics file and revokes the Object URL.
 * @param {object} event
 * @param {Date} [now]
 * @returns {boolean} true if download triggered, false if invalid event
 */
export function downloadIcsFile(event, now = new Date()) {
  const icsContent = buildIcs(event, now);
  if (!icsContent) return false;

  const blob = new Blob([icsContent], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const eventId = event._id ?? event.id ?? "event";
  const filename = `event-${eventId}.ics`;

  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  // Revoke object URL after download
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 100);

  return true;
}
