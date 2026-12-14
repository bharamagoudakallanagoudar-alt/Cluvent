/**
 * Derives per-category progress bars from the proctor detail payload.
 * Caps come from each ledger row's frozen activityCategorySnapshot.
 */

export const DEFAULT_CATEGORY_CAP = 20;

export function getLedgerSourceLabel(row) {
  return row?.sourceType === "volunteer" ? "Volunteer" : null;
}

export function getVolunteerHoursEvidence(row) {
  if (row?.sourceType !== "volunteer") return null;
  if (row.hoursWorkedSnapshot === null || row.hoursWorkedSnapshot === undefined || row.hoursWorkedSnapshot === "") {
    return null;
  }
  const hours = Number(row.hoursWorkedSnapshot);
  if (!Number.isFinite(hours) || hours < 0) return null;
  return `${hours} ${hours === 1 ? "hour" : "hours"} worked`;
}

export function deriveCategoryProgress(categoryBreakdown = {}, ledger = []) {
  const caps = new Map();
  const labels = new Map();

  for (const row of ledger) {
    const code = row?.categoryCode;
    if (!code) continue;
    const snapshot = row?.eventId?.activityCategorySnapshot;
    if (snapshot?.categoryMaxPoints) {
      caps.set(code, Number(snapshot.categoryMaxPoints) || DEFAULT_CATEGORY_CAP);
    }
    labels.set(code, snapshot?.categoryName || labels.get(code) || code);
  }

  return Object.entries(categoryBreakdown || {})
    .map(([code, rawPoints]) => {
      const points = Number(rawPoints) || 0;
      const cap = caps.get(code) || DEFAULT_CATEGORY_CAP;
      return {
        code,
        label: labels.get(code) || code.replaceAll("_", " "),
        points,
        cap,
        percent: cap > 0 ? Math.min(100, Math.round((points / cap) * 100)) : 0,
      };
    })
    .sort((a, b) => b.points - a.points || a.label.localeCompare(b.label));
}
