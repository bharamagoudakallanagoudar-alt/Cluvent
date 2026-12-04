export const STAT_KEYS = [
  { key: "upcomingEvents", label: "Upcoming events", accent: "accent" },
  { key: "clubs", label: "Campus clubs", accent: "violet" },
  { key: "registrations", label: "Registrations", accent: "teal" },
  { key: "certificatesIssued", label: "Certificates issued", accent: "accent" },
];

export const MARQUEE_CLUB_THRESHOLD = 4;

/**
 * Returns true only when there are at least 4 valid clubs to warrant a scrolling marquee.
 */
export function shouldUseClubsMarquee(clubs) {
  return Array.isArray(clubs) && clubs.length >= MARQUEE_CLUB_THRESHOLD;
}

/**
 * Formats a public aggregate stat count using clean tabular integer formatting,
 * or returns an em dash when loading/failed/unavailable.
 */
export function formatLandingStatValue(value) {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    return "—";
  }
  return Math.round(value).toLocaleString("en-IN");
}

/**
 * Normalizes /api/public/stats response payload into finite non-negative integer counts or null.
 */
export function normalizePublicStats(payload) {
  if (!payload || typeof payload !== "object") {
    return null;
  }

  const readCount = (key) => {
    const num = Number(payload[key]);
    return Number.isFinite(num) && num >= 0 ? Math.round(num) : null;
  };

  return {
    upcomingEvents: readCount("upcomingEvents"),
    clubs: readCount("clubs"),
    registrations: readCount("registrations"),
    certificatesIssued: readCount("certificatesIssued"),
  };
}

/**
 * Normalizes /api/public/clubs items to strictly public display fields (no lead/PII fields).
 */
export function normalizePublicClubs(clubs) {
  if (!Array.isArray(clubs)) {
    return [];
  }
  return clubs
    .filter((club) => club && typeof club.name === "string" && club.name.trim().length > 0)
    .slice(0, 50)
    .map((club, idx) => ({
      id: club.id ? String(club.id) : `club-${idx}`,
      name: club.name.trim(),
      logo: typeof club.logo === "string" ? club.logo.trim() : "",
      description: typeof club.description === "string" ? club.description.trim() : "",
    }));
}
