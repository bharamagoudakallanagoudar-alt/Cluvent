/**
 * Formats event date and time according to Cluvent standards.
 * If the event ends on a later calendar day than it starts:
 *   primary: "Sat, 14 Nov, 02:30 pm"
 *   secondary: "ends Sun, 15 Nov, 02:30 am"
 * If it starts and ends on the same calendar day:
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
    d.toLocaleDateString("en-IN", {
      weekday: "short",
      day: "numeric",
      month: "short",
    });

  const formatTime = (d) =>
    d.toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    }).toLowerCase();

  // Compare calendar days
  const isMultiDay =
    end &&
    !isNaN(end.getTime()) &&
    (start.getFullYear() !== end.getFullYear() ||
      start.getMonth() !== end.getMonth() ||
      start.getDate() !== end.getDate());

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
