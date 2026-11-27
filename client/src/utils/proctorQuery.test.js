import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_PROCTOR_FILTERS,
  PROCTOR_PAGE_SIZE,
  buildProctorSearchParams,
  hasActiveFilters,
  parseProctorFilters,
  toProctorApiQuery,
  withFilterChange,
} from "./proctorQuery.js";

test("parseProctorFilters - defaults on empty params", () => {
  const filters = parseProctorFilters(new URLSearchParams());
  assert.deepEqual(filters, {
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
});

test("parseProctorFilters - accepts valid values and normalizes case", () => {
  const filters = parseProctorFilters(
    new URLSearchParams({
      page: "3",
      limit: "50",
      search: "  ananya  ",
      section: "b",
      profileStatus: "needs_correction",
      belowPoints: "12",
      sortBy: "pointsTotal",
      order: "desc",
      threshold: "35",
    })
  );

  assert.equal(filters.page, 3);
  assert.equal(filters.limit, 50);
  assert.equal(filters.search, "ananya");
  assert.equal(filters.section, "B");
  assert.equal(filters.profileStatus, "needs_correction");
  assert.equal(filters.belowPoints, "12");
  assert.equal(filters.sortBy, "pointsTotal");
  assert.equal(filters.order, "desc");
  assert.equal(filters.threshold, 35);
});

test("parseProctorFilters - rejects out-of-range and unknown values", () => {
  const filters = parseProctorFilters(
    new URLSearchParams({
      page: "0",
      limit: "500",
      section: "Z",
      profileStatus: "approved",
      belowPoints: "-2",
      sortBy: "email",
      order: "sideways",
      threshold: "101",
    })
  );

  assert.equal(filters.page, 1);
  assert.equal(filters.limit, PROCTOR_PAGE_SIZE);
  assert.equal(filters.section, "");
  assert.equal(filters.profileStatus, "");
  assert.equal(filters.belowPoints, "");
  assert.equal(filters.sortBy, "rollNo");
  assert.equal(filters.order, "asc");
  assert.equal(filters.threshold, 20);
});

test("buildProctorSearchParams - omits defaults and includes active filters", () => {
  const defaults = buildProctorSearchParams(DEFAULT_PROCTOR_FILTERS);
  assert.equal(defaults.toString(), "");

  const params = buildProctorSearchParams({
    ...DEFAULT_PROCTOR_FILTERS,
    page: 2,
    search: "kiran",
    section: "A",
    belowPoints: "5",
    sortBy: "name",
    order: "desc",
    threshold: 25,
  });

  assert.equal(params.get("page"), "2");
  assert.equal(params.get("search"), "kiran");
  assert.equal(params.get("section"), "A");
  assert.equal(params.get("belowPoints"), "5");
  assert.equal(params.get("sortBy"), "name");
  assert.equal(params.get("order"), "desc");
  assert.equal(params.get("threshold"), "25");
  assert.equal(params.get("limit"), null);
});

test("toProctorApiQuery - sends only API-supported values", () => {
  const query = toProctorApiQuery({
    ...DEFAULT_PROCTOR_FILTERS,
    page: 4,
    search: "ravi",
    belowPoints: "0",
    threshold: 30,
  });

  assert.deepEqual(query, {
    page: 4,
    limit: PROCTOR_PAGE_SIZE,
    sortBy: "rollNo",
    order: "asc",
    search: "ravi",
    belowPoints: "0",
  });
});

test("withFilterChange - resets page unless the patch sets it", () => {
  const current = { ...DEFAULT_PROCTOR_FILTERS, page: 6, search: "abc" };
  assert.equal(withFilterChange(current, { section: "B" }).page, 1);
  assert.equal(withFilterChange(current, { page: 3 }).page, 3);
  assert.equal(withFilterChange(current, { section: "B" }).search, "abc");
});

test("hasActiveFilters - detects filters, sort, order, and page", () => {
  assert.equal(hasActiveFilters(DEFAULT_PROCTOR_FILTERS), false);
  assert.equal(hasActiveFilters({ ...DEFAULT_PROCTOR_FILTERS, search: "x" }), true);
  assert.equal(hasActiveFilters({ ...DEFAULT_PROCTOR_FILTERS, page: 2 }), true);
  assert.equal(hasActiveFilters({ ...DEFAULT_PROCTOR_FILTERS, order: "desc" }), true);
});
