const IST_TIME_ZONE = "Asia/Kolkata";

function getDatePartsInIst(dateInput) {
  const date = new Date(dateInput);
  if (!Number.isFinite(date.getTime())) return null;

  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: IST_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const value = (type) => parts.find((part) => part.type === type)?.value;
  return { year: value("year"), month: value("month"), day: value("day") };
}

function getIstDayKey(dateInput) {
  const parts = getDatePartsInIst(dateInput);
  return parts ? `${parts.year}-${parts.month}-${parts.day}` : null;
}

export function groupEventsByIstMonth(events) {
  if (!Array.isArray(events)) return [];

  const sortedEvents = events
    .filter((event) => Number.isFinite(new Date(event?.startTime).getTime()))
    .slice()
    .sort((left, right) => new Date(left.startTime).getTime() - new Date(right.startTime).getTime());
  const groups = new Map();

  for (const event of sortedEvents) {
    const date = new Date(event.startTime);
    const parts = getDatePartsInIst(date);
    const key = `${parts.year}-${parts.month}`;
    if (!groups.has(key)) {
      groups.set(key, {
        key,
        label: new Intl.DateTimeFormat("en-US", {
          timeZone: IST_TIME_ZONE,
          month: "long",
          year: "numeric",
        }).format(date),
        events: [],
      });
    }
    groups.get(key).events.push(event);
  }

  return [...groups.values()];
}

export function getUpcomingWeekendEvents(events, now = new Date()) {
  if (!Array.isArray(events)) return [];

  const currentParts = getDatePartsInIst(now);
  if (!currentParts) return [];

  const wallDate = new Date(Date.UTC(
    Number(currentParts.year),
    Number(currentParts.month) - 1,
    Number(currentParts.day)
  ));
  const weekday = wallDate.getUTCDay();
  const daysUntilFriday = weekday === 6 ? -1 : weekday === 0 ? -2 : (5 - weekday + 7) % 7;
  const friday = new Date(wallDate);
  friday.setUTCDate(friday.getUTCDate() + daysUntilFriday);
  const monday = new Date(friday);
  monday.setUTCDate(monday.getUTCDate() + 3);
  const fridayKey = friday.toISOString().slice(0, 10);
  const mondayKey = monday.toISOString().slice(0, 10);

  return events
    .filter((event) => {
      const startKey = getIstDayKey(event?.startTime);
      return startKey && startKey >= fridayKey && startKey < mondayKey;
    })
    .slice()
    .sort((left, right) => new Date(left.startTime).getTime() - new Date(right.startTime).getTime());
}

export function getTrendingEvents(events, limit = 6) {
  if (!Array.isArray(events) || !Number.isInteger(limit) || limit < 1) return [];

  return events
    .filter((event) =>
      Number.isFinite(event?.capacity) &&
      event.capacity > 0 &&
      Number.isFinite(event?.seatsLeft)
    )
    .map((event) => ({
      event,
      registrationCount: Math.min(event.capacity, Math.max(0, event.capacity - event.seatsLeft)),
    }))
    .filter((item) => item.registrationCount > 0)
    .sort((left, right) =>
      right.registrationCount - left.registrationCount ||
      new Date(left.event.startTime).getTime() - new Date(right.event.startTime).getTime()
    )
    .slice(0, limit);
}
