/**
 * Proctor dashboard URL-query helpers.
 * All filter state lives in the URL so back/forward and refreshes are stable.
 */

import { ALLOWED_SECTIONS } from "../constants/academic.js";

export const PROCTOR_PAGE_SIZE = 20;
export const PROCTOR_SORT_FIELDS = ["rollNo", "name", "pointsTotal"];
export const PROCTOR_PROFILE_STATUSES = ["verified", "unverified", "needs_correction"];

export const DEFAULT_PROCTOR_FILTERS = Object.freeze({
  page: 1,
  limit: PROCTOR_PAGE_SIZE,
  search: "",
  section: "",
  profileStatus: "",
  belowPoints: "",
  sortBy: "rollNo",
  order: "asc",
  threshold: 20,
});

function readParam(source, key) {
  if (!source) return null;
  if (typeof source.get === "function") return source.get(key);
  return source[key] ?? null;
}

function toInt(value, fallback, min, max) {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) return fallback;
  return parsed;
}

export function parseProctorFilters(searchParams) {
  const rawPage = readParam(searchParams, "page");
  const rawLimit = readParam(searchParams, "limit");
  const rawSection = readParam(searchParams, "section");
  const rawProfile = readParam(searchParams, "profileStatus");
  const rawBelow = readParam(searchParams, "belowPoints");
  const rawSort = readParam(searchParams, "sortBy");
  const rawOrder = readParam(searchParams, "order");
  const rawThreshold = readParam(searchParams, "threshold");
  const rawSearch = readParam(searchParams, "search") || "";

  const section = (rawSection || "").trim().toUpperCase();
  const profileStatus = (rawProfile || "").trim();
  const belowTrimmed = (rawBelow || "").trim();
  const belowNumber = Number(belowTrimmed);

  return {
    page: toInt(rawPage, 1, 1, 100000),
    limit: toInt(rawLimit, PROCTOR_PAGE_SIZE, 1, 50),
    search: rawSearch.trim(),
    section: ALLOWED_SECTIONS.includes(section) ? section : "",
    profileStatus: PROCTOR_PROFILE_STATUSES.includes(profileStatus) ? profileStatus : "",
    belowPoints:
      belowTrimmed !== "" && Number.isInteger(belowNumber) && belowNumber >= 0
        ? String(belowNumber)
        : "",
    sortBy: PROCTOR_SORT_FIELDS.includes(rawSort) ? rawSort : "rollNo",
    order: rawOrder === "desc" ? "desc" : "asc",
    threshold: toInt(rawThreshold, 20, 1, 100),
  };
}

export function buildProctorSearchParams(filters = {}) {
  const merged = { ...DEFAULT_PROCTOR_FILTERS, ...filters };
  const params = new URLSearchParams();

  if (merged.page > 1) params.set("page", String(merged.page));
  if (merged.limit !== PROCTOR_PAGE_SIZE) params.set("limit", String(merged.limit));
  if (merged.search) params.set("search", merged.search);
  if (merged.section) params.set("section", merged.section);
  if (merged.profileStatus) params.set("profileStatus", merged.profileStatus);
  if (merged.belowPoints !== "") params.set("belowPoints", String(merged.belowPoints));
  if (merged.sortBy !== "rollNo") params.set("sortBy", merged.sortBy);
  if (merged.order !== "asc") params.set("order", merged.order);
  if (merged.threshold !== 20) params.set("threshold", String(merged.threshold));

  return params;
}

export function toProctorApiQuery(filters = {}) {
  const merged = { ...DEFAULT_PROCTOR_FILTERS, ...filters };
  const query = {
    page: merged.page,
    limit: merged.limit,
    sortBy: merged.sortBy,
    order: merged.order,
  };

  if (merged.search) query.search = merged.search;
  if (merged.section) query.section = merged.section;
  if (merged.profileStatus) query.profileStatus = merged.profileStatus;
  if (merged.belowPoints !== "") query.belowPoints = merged.belowPoints;

  return query;
}

export function withFilterChange(filters, patch) {
  return {
    ...DEFAULT_PROCTOR_FILTERS,
    ...filters,
    ...patch,
    page: patch && patch.page !== undefined ? patch.page : 1,
  };
}

export function hasActiveFilters(filters = {}) {
  const merged = { ...DEFAULT_PROCTOR_FILTERS, ...filters };
  return Boolean(
    merged.search ||
      merged.section ||
      merged.profileStatus ||
      merged.belowPoints !== "" ||
      merged.page > 1 ||
      merged.sortBy !== "rollNo" ||
      merged.order !== "asc"
  );
}
