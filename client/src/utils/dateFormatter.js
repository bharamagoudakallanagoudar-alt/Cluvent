const IST_TIMEZONE = "Asia/Kolkata";

/**
 * Returns a calendar day comparison key (YYYY-MM-DD) computed strictly in Asia/Kolkata.
 */
function getIstDateKey(date) {
  const parts = new Intl.DateTimeFormat("en-IN", {
    timeZone: IST_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const get = (type) => parts.find((p) => p.type === type)?.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/**
 * Formats event date and time according to Cluvent standards, pinned strictly to Asia/Kolkata (IST).
 * If the event ends on a later calendar day in IST:
 *   primary: "Sat, 14 Nov, 02:30 pm"
 *   secondary: "ends Sun, 15 Nov, 02:30 am"
 * If it starts and ends on the same calendar day in IST:
 *   primary: "Sat, 14 Nov"
 *   secondary: "02:30 pm - 09:00 pm"
 */
export function formatEventSchedule(event) {
  if (!event) {
    return { primary: "Date TBA", secondary: "Time TBA", isMultiDay: false };
  }

  const start = event.startTime ? new Date(event.startTime) : null;
  const end = event.endTime ? new Date(event.endTime) : null;

  if (!start || isNaN(start.getTime())) {
    return {
      primary: event.date || "Upcoming",
      secondary: event.time || "Time TBA",
      isMultiDay: false,
    };
  }

  const formatDay = (d) =>
    new Intl.DateTimeFormat("en-IN", {
      timeZone: IST_TIMEZONE,
      weekday: "short",
      day: "numeric",
      month: "short",
    }).format(d);

  const formatTime = (d) =>
    new Intl.DateTimeFormat("en-IN", {
      timeZone: IST_TIMEZONE,
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    })
      .format(d)
      .toLowerCase();

  // Compare calendar days strictly in Asia/Kolkata
  const isMultiDay =
    end && !isNaN(end.getTime()) && getIstDateKey(start) !== getIstDateKey(end);

  if (isMultiDay) {
    return {
      primary: `${formatDay(start)}, ${formatTime(start)}`,
      secondary: `ends ${formatDay(end)}, ${formatTime(end)}`,
      isMultiDay: true,
    };
  }

  // Same calendar day
  const startTimeStr = formatTime(start);
  const endTimeStr = end && !isNaN(end.getTime()) ? formatTime(end) : null;

  return {
    primary: formatDay(start),
    secondary: endTimeStr ? `${startTimeStr} - ${endTimeStr}` : startTimeStr,
    isMultiDay: false,
  };
}

/**
 * Returns formatted month abbreviation and day for date badges strictly in Asia/Kolkata.
 */
export function getIstDateBadge(dateInput) {
  if (!dateInput) return { day: "14", month: "NOV" };
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return { day: "14", month: "NOV" };

  const dayStr = new Intl.DateTimeFormat("en-IN", {
    timeZone: IST_TIMEZONE,
    day: "numeric",
  }).format(d);

  const monthStr = new Intl.DateTimeFormat("en-IN", {
    timeZone: IST_TIMEZONE,
    month: "short",
  })
    .format(d)
    .toUpperCase();

  return { day: dayStr, month: monthStr };
}

