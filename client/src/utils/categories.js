/**
 * Returns distinct themed chip classes for event categories.
 * Enforces contrast in both Light and Dark themes via CSS tokens.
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

