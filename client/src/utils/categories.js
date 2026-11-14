/**
 * Canonical event categories.
 * MUST match server/src/models/Event.js EVENT_CATEGORIES exactly.
 */
export const EVENT_CATEGORIES = [
  "Technical",
  "Workshop",
  "Hackathon",
  "Cultural",
  "Sports",
  "Social",
  "General",
];

export const CATEGORY_CHIPS = ["All", ...EVENT_CATEGORIES];

/**
 * Returns distinct themed chip classes for event categories.
 * Enforces contrast in both Light and Dark themes via CSS tokens.
 * Unknown or unsupported categories cleanly fall back to "chip-other".
 */
export function getCategoryChipClass(category) {
  const cat = (category || "").toLowerCase();
  if (cat.includes("hack")) {
    return "chip-hackathon";
  }
  if (cat.includes("work")) {
    return "chip-workshop";
  }
  if (cat.includes("tech")) {
    return "chip-technical";
  }
  if (cat.includes("cult")) {
    return "chip-cultural";
  }
  return "chip-other";
}


