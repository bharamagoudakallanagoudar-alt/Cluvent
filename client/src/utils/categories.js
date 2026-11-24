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

export const ALL_CATEGORIES = EVENT_CATEGORIES;

export const CATEGORY_CHIPS = ["All", ...EVENT_CATEGORIES];

/**
 * Returns distinct themed chip classes for event categories.
 * Enforces contrast in both Light and Dark themes via CSS tokens.
 * Unknown or unsupported categories cleanly fall back to "chip-other".
 */
export function getCategoryChipClass(category) {
  const cat = (category || "").toLowerCase();
  if (cat.includes("tech")) {
    return "chip-technical";
  }
  if (cat.includes("work")) {
    return "chip-workshop";
  }
  if (cat.includes("hack")) {
    return "chip-hackathon";
  }
  if (cat.includes("cult")) {
    return "chip-cultural";
  }
  if (cat.includes("sport")) {
    return "chip-sports";
  }
  if (cat.includes("soc")) {
    return "chip-social";
  }
  return "chip-general";
}

/**
 * Returns complete category theme metadata.
 * Unknown or empty categories fall back to "General".
 */
export function getCategoryTheme(category) {
  const cat = (category || "").toLowerCase();
  if (cat.includes("tech")) {
    return { name: "Technical", chipClass: "chip-technical", dotVar: "var(--cat-tech-dot)" };
  }
  if (cat.includes("work")) {
    return { name: "Workshop", chipClass: "chip-workshop", dotVar: "var(--cat-workshop-dot)" };
  }
  if (cat.includes("hack")) {
    return { name: "Hackathon", chipClass: "chip-hackathon", dotVar: "var(--cat-hackathon-dot)" };
  }
  if (cat.includes("cult")) {
    return { name: "Cultural", chipClass: "chip-cultural", dotVar: "var(--cat-cultural-dot)" };
  }
  if (cat.includes("sport")) {
    return { name: "Sports", chipClass: "chip-sports", dotVar: "var(--cat-sports-dot)" };
  }
  if (cat.includes("soc")) {
    return { name: "Social", chipClass: "chip-social", dotVar: "var(--cat-social-dot)" };
  }
  return { name: "General", chipClass: "chip-general", dotVar: "var(--cat-general-dot)" };
}

/**
 * Returns solid background classes with #FFFFFF white text.
 * WCAG AA contrast >= 4.5:1 guaranteed across all categories.
 */
export function getCategorySolidClass(category) {
  const cat = (category || "").toLowerCase();
  if (cat.includes("tech")) {
    return "chip-solid-technical";
  }
  if (cat.includes("work")) {
    return "chip-solid-workshop";
  }
  if (cat.includes("hack")) {
    return "chip-solid-hackathon";
  }
  if (cat.includes("cult")) {
    return "chip-solid-cultural";
  }
  if (cat.includes("sport")) {
    return "chip-solid-sports";
  }
  if (cat.includes("soc")) {
    return "chip-solid-social";
  }
  return "chip-solid-general";
}


