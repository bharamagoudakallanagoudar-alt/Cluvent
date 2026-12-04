import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../../context/AuthContext.jsx";
import { getProctorStudents, getProctorSummary } from "../../api/proctor.js";
import {
  buildProctorSearchParams,
  hasActiveFilters,
  parseProctorFilters,
  toProctorApiQuery,
  withFilterChange,
} from "../../utils/proctorQuery.js";
import { ALLOWED_SECTIONS } from "../../constants/academic.js";
import { getProfileStatusMeta } from "../../utils/verification.js";
import { validateThreshold } from "../../utils/proctorValidators.js";
import VerificationBadge from "../../components/proctor/VerificationBadge.jsx";
import {
  EmptyState,
  ErrorState,
  ListSkeleton,
  Skeleton,
} from "../../components/common/AsyncState.jsx";
import { CountUpValue } from "../../components/common/MotionHelpers.jsx";
import { ChevronLeft, ChevronRight, Search, X } from "lucide-react";

function StatCard({ label, value, hint, loading, index = 0, children }) {
  return (
    <div
      className="rounded-2xl cv-card cv-card-interactive cv-stagger-item p-4 space-y-1.5"
      style={{ "--cv-stagger": index }}
    >
      <div className="text-[11px] font-semibold text-muted">{label}</div>
      {loading ? (
        <Skeleton className="h-7 w-14" />
      ) : (
        <div className="text-2xl font-black text-ink tabular-nums">
          {typeof value === "number" ? <CountUpValue value={value} loading={loading} /> : value}
        </div>
      )}
      {children}
      {hint && <div className="text-[10px] text-muted leading-tight">{hint}</div>}
    </div>
  );
}

export default function ProctorDashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const filters = useMemo(() => parseProctorFilters(searchParams), [searchParams]);

  const [summary, setSummary] = useState(null);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [summaryError, setSummaryError] = useState(null);

  const [students, setStudents] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 0 });
  const [studentsLoading, setStudentsLoading] = useState(true);
  const [studentsError, setStudentsError] = useState(null);

  const [searchInput, setSearchInput] = useState(filters.search);
  const [belowInput, setBelowInput] = useState(filters.belowPoints);
  const [thresholdInput, setThresholdInput] = useState(String(filters.threshold));
  const [thresholdError, setThresholdError] = useState(null);

  const summaryAbortRef = useRef(null);
  const summaryRequestRef = useRef(0);
  const studentsAbortRef = useRef(null);
  const studentsRequestRef = useRef(0);

  useEffect(() => {
    setSearchInput(filters.search);
  }, [filters.search]);

  useEffect(() => {
    setBelowInput(filters.belowPoints);
  }, [filters.belowPoints]);

  useEffect(() => {
    setThresholdInput(String(filters.threshold));
    setThresholdError(null);
  }, [filters.threshold]);

  const updateFilters = useCallback(
    (patch) => {
      const next = withFilterChange(filters, patch);
      setSearchParams(buildProctorSearchParams(next), { replace: true });
    },
    [filters, setSearchParams]
  );

  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed === filters.search) return undefined;
    const timer = setTimeout(() => {
      updateFilters({ search: trimmed });
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput, filters.search, updateFilters]);

  const loadSummary = useCallback(async () => {
    summaryAbortRef.current?.abort();
    const controller = new AbortController();
    summaryAbortRef.current = controller;
    const requestId = ++summaryRequestRef.current;

    setSummaryLoading(true);
    setSummaryError(null);

    try {
      const res = await getProctorSummary({
        threshold: filters.threshold,
        signal: controller.signal,
      });
      if (requestId !== summaryRequestRef.current || controller.signal.aborted) return;
      setSummary(res?.data ?? null);
    } catch (err) {
      if (controller.signal.aborted || requestId !== summaryRequestRef.current) return;
      setSummaryError(err?.message ?? "Failed to load proctor summary");
    } finally {
      if (requestId === summaryRequestRef.current) setSummaryLoading(false);
    }
  }, [filters.threshold]);

  const apiQuery = useMemo(() => toProctorApiQuery(filters), [filters]);

  const loadStudents = useCallback(async () => {
    studentsAbortRef.current?.abort();
    const controller = new AbortController();
    studentsAbortRef.current = controller;
    const requestId = ++studentsRequestRef.current;

    setStudentsLoading(true);
    setStudentsError(null);
    setStudents([]);

    try {
      const res = await getProctorStudents(apiQuery, { signal: controller.signal });
      if (requestId !== studentsRequestRef.current || controller.signal.aborted) return;

      const nextPagination = res?.data?.pagination ?? {
        page: 1,
        limit: 20,
        total: 0,
        totalPages: 0,
      };
      const lastPage = Math.max(1, nextPagination.totalPages || 0);
      if (filters.page > lastPage) {
        setSearchParams(
          buildProctorSearchParams({ ...filters, page: lastPage }),
          { replace: true }
        );
        return;
      }

      setStudents(Array.isArray(res?.data?.students) ? res.data.students : []);
      setPagination(nextPagination);
    } catch (err) {
      if (controller.signal.aborted || requestId !== studentsRequestRef.current) return;
      setStudentsError(err?.message ?? "Failed to load students");
    } finally {
      if (requestId === studentsRequestRef.current) setStudentsLoading(false);
    }
  }, [apiQuery, filters, setSearchParams]);

  useEffect(() => {
    loadSummary();
    return () => summaryAbortRef.current?.abort();
  }, [loadSummary]);

  useEffect(() => {
    loadStudents();
    return () => studentsAbortRef.current?.abort();
  }, [loadStudents]);

  const commitThreshold = () => {
    const result = validateThreshold(thresholdInput);
    if (!result.valid) {
      setThresholdError(result.error);
      return;
    }
    setThresholdError(null);
    setThresholdInput(String(result.value));
    if (result.value !== filters.threshold) updateFilters({ threshold: result.value });
  };

  const commitBelowPoints = () => {
    const trimmed = belowInput.trim();
    if (trimmed === filters.belowPoints) return;
    const number = Number(trimmed);
    if (trimmed !== "" && (!Number.isInteger(number) || number < 0)) {
      setBelowInput(filters.belowPoints);
      return;
    }
    updateFilters({ belowPoints: trimmed === "" ? "" : String(number) });
  };

  const clearFilters = () => {
    setSearchParams(
      buildProctorSearchParams({ threshold: filters.threshold }),
      { replace: true }
    );
  };

  const activeFilters = hasActiveFilters(filters);
  const summaryPoints = summary?.points;
  const summaryProfiles = summary?.profiles;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-4 border-b border-line">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-accent">
            Faculty Proctoring
          </span>
          <h1 className="text-2xl sm:text-3xl font-black text-ink mt-0.5">Proctor Dashboard</h1>
          <p className="text-xs text-muted mt-1 max-w-2xl">
            {user?.name ? `${user.name} · ` : ""}Students inside your active branch, batch, and section
            assignments.
          </p>
        </div>
        <span className="text-[11px] font-semibold text-muted">
          {studentsLoading ? "Refreshing directory..." : `${pagination.total} students in scope`}
        </span>
      </div>

      <section aria-label="Proctor summary" className="space-y-3">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <StatCard
            index={0}
            label="Total students"
            value={summary?.totalAssigned ?? 0}
            loading={summaryLoading && !summary}
            hint="Active assignments only"
          />
          <StatCard
            index={1}
            label="Profiles verified"
            value={summaryProfiles?.verified ?? 0}
            loading={summaryLoading && !summary}
            hint={`${summaryProfiles?.unverified ?? 0} awaiting · ${summaryProfiles?.needs_correction ?? 0} need correction`}
          />
          <StatCard
            index={2}
            label="Average points"
            value={summaryPoints?.averagePoints ?? 0}
            loading={summaryLoading && !summary}
            hint="Across assigned students"
          />
          <StatCard
            index={3}
            label="Pending points verifications"
            value={summaryPoints?.pendingPointsVerifications ?? 0}
            loading={summaryLoading && !summary}
            hint="Ledger rows awaiting review"
          />
        </div>

        <div className="rounded-2xl cv-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-semibold text-muted">Below threshold</div>
            <div className="text-2xl font-black text-ink tabular-nums">
              {summaryLoading && !summary ? "--" : <CountUpValue value={summaryPoints?.belowThresholdCount ?? 0} loading={summaryLoading && !summary} />}
            </div>
            <div className="text-[10px] text-muted">
              Students with fewer than {filters.threshold} points
            </div>
          </div>
          <div className="flex items-end gap-2">
            <div>
              <label htmlFor="threshold" className="block text-[11px] font-semibold text-ink mb-1">
                Threshold
              </label>
              <input
                id="threshold"
                type="number"
                min="1"
                max="100"
                step="1"
                value={thresholdInput}
                onChange={(event) => setThresholdInput(event.target.value)}
                onBlur={commitThreshold}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    commitThreshold();
                  }
                }}
                className="w-24 px-3 py-2 rounded-xl border border-line bg-raised text-xs text-ink tabular-nums focus-visible:outline-2 focus-visible:outline-accent"
              />
            </div>
            <button
              type="button"
              onClick={commitThreshold}
              className="px-3 py-2 rounded-xl border border-line text-xs font-bold text-ink hover:border-accent cv-pressable focus-visible:outline-2 focus-visible:outline-accent"
            >
              Apply
            </button>
          </div>
        </div>
        {thresholdError && (
          <p role="alert" className="text-[11px] font-semibold" style={{ color: "var(--cat-cultural-text)" }}>
            {thresholdError}
          </p>
        )}
        {summaryError && (
          <ErrorState message={summaryError} onRetry={loadSummary} />
        )}
      </section>

      <section className="rounded-3xl cv-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-end gap-3">
          <div className="flex-1 min-w-0">
            <label htmlFor="proctor-search" className="block text-[11px] font-semibold text-ink mb-1">
              Search students
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-muted absolute left-3 top-2.5" aria-hidden="true" />
              <input
                id="proctor-search"
                type="search"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Name or USN"
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-line bg-raised text-xs text-ink focus-visible:outline-2 focus-visible:outline-accent"
              />
            </div>
          </div>

          <div>
            <label htmlFor="filter-section" className="block text-[11px] font-semibold text-ink mb-1">
              Section
            </label>
            <select
              id="filter-section"
              value={filters.section}
              onChange={(event) => updateFilters({ section: event.target.value })}
              className="w-full lg:w-32 px-3 py-2 rounded-xl border border-line bg-raised text-xs text-ink focus-visible:outline-2 focus-visible:outline-accent"
            >
              <option value="">All sections</option>
              {ALLOWED_SECTIONS.map((section) => (
                <option key={section} value={section}>
                  Section {section}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="filter-profile" className="block text-[11px] font-semibold text-ink mb-1">
              Profile status
            </label>
            <select
              id="filter-profile"
              value={filters.profileStatus}
              onChange={(event) => updateFilters({ profileStatus: event.target.value })}
              className="w-full lg:w-44 px-3 py-2 rounded-xl border border-line bg-raised text-xs text-ink focus-visible:outline-2 focus-visible:outline-accent"
            >
              <option value="">Any profile status</option>
              <option value="verified">Verified</option>
              <option value="unverified">Awaiting verification</option>
              <option value="needs_correction">Needs correction</option>
            </select>
          </div>

          <div>
            <label htmlFor="filter-below" className="block text-[11px] font-semibold text-ink mb-1">
              Below points
            </label>
            <input
              id="filter-below"
              type="number"
              min="0"
              step="1"
              value={belowInput}
              onChange={(event) => setBelowInput(event.target.value)}
              onBlur={commitBelowPoints}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  commitBelowPoints();
                }
              }}
              placeholder="Any"
              className="w-full lg:w-28 px-3 py-2 rounded-xl border border-line bg-raised text-xs text-ink tabular-nums focus-visible:outline-2 focus-visible:outline-accent"
            />
          </div>

          <div>
            <label htmlFor="filter-sort" className="block text-[11px] font-semibold text-ink mb-1">
              Sort
            </label>
            <select
              id="filter-sort"
              value={filters.sortBy}
              onChange={(event) => updateFilters({ sortBy: event.target.value })}
              className="w-full lg:w-36 px-3 py-2 rounded-xl border border-line bg-raised text-xs text-ink focus-visible:outline-2 focus-visible:outline-accent"
            >
              <option value="rollNo">USN</option>
              <option value="name">Name</option>
              <option value="pointsTotal">Points</option>
            </select>
          </div>

          <div>
            <label htmlFor="filter-order" className="block text-[11px] font-semibold text-ink mb-1">
              Order
            </label>
            <select
              id="filter-order"
              value={filters.order}
              onChange={(event) => updateFilters({ order: event.target.value })}
              className="w-full lg:w-28 px-3 py-2 rounded-xl border border-line bg-raised text-xs text-ink focus-visible:outline-2 focus-visible:outline-accent"
            >
              <option value="asc">Ascending</option>
              <option value="desc">Descending</option>
            </select>
          </div>

          {activeFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-line text-xs font-bold text-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-accent"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
              Clear
            </button>
          )}
        </div>

        <div className="border-t border-line pt-4">
          {studentsError ? (
            <ErrorState message={studentsError} onRetry={loadStudents} />
          ) : studentsLoading ? (
            <ListSkeleton rows={5} />
          ) : students.length === 0 ? (
            <EmptyState
              title="No students match these filters"
              message="Try clearing filters or widening the points threshold."
            />
          ) : (
            <>
              <div className="hidden sm:block overflow-hidden rounded-2xl border border-line">
                <table className="w-full text-left text-xs">
                  <thead className="bg-raised text-[10px] uppercase tracking-wide text-muted">
                    <tr>
                      <th scope="col" className="px-3 py-2.5 font-bold">Student</th>
                      <th scope="col" className="px-3 py-2.5 font-bold">Class</th>
                      <th scope="col" className="px-3 py-2.5 font-bold">Points</th>
                      <th scope="col" className="px-3 py-2.5 font-bold">Verification</th>
                      <th scope="col" className="px-3 py-2.5 font-bold">Flags</th>
                    </tr>
                  </thead>
                  <tbody>
                    {students.map((student) => {
                      const profileMeta = getProfileStatusMeta(
                        student.profileVerification?.status
                      );
                      const lowPoints = (student.pointsTotal ?? 0) < filters.threshold;
                      const pending = student.pendingPointsCount > 0;
                      return (
                        <tr
                          key={student.id}
                          onClick={() => navigate(`/proctor/students/${student.id}`)}
                          className="border-t border-line hover:bg-raised/60 cursor-pointer"
                        >
                          <td className="px-3 py-3">
                            <Link
                              to={`/proctor/students/${student.id}`}
                              className="font-bold text-ink hover:text-accent focus-visible:outline-2 focus-visible:outline-accent rounded"
                            >
                              {student.name}
                            </Link>
                            <div className="text-[10px] text-muted truncate max-w-[26ch]">
                              {student.email}
                            </div>
                            <div className="text-[10px] text-muted font-mono">{student.rollNo || "No USN"}</div>
                          </td>
                          <td className="px-3 py-3 text-muted">
                            {student.branch || "--"} · Year {student.year ?? "--"} · Sec {student.section || "--"}
                          </td>
                          <td className="px-3 py-3 font-bold text-ink tabular-nums">
                            {student.pointsTotal ?? 0}
                          </td>
                          <td className="px-3 py-3">
                            <VerificationBadge label={profileMeta.label} tone={profileMeta.tone} />
                          </td>
                          <td className="px-3 py-3">
                            <div className="flex flex-wrap gap-1">
                              {lowPoints && (
                                <VerificationBadge
                                  label="Low points"
                                  tone="warning"
                                  title={`Below ${filters.threshold} points`}
                                />
                              )}
                              {pending && (
                                <VerificationBadge
                                  label={`${student.pendingPointsCount} pending`}
                                  tone="warning"
                                  title="Points ledger rows awaiting verification"
                                />
                              )}
                              {!lowPoints && !pending && (
                                <span className="text-[10px] text-muted">No flags</span>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="sm:hidden space-y-3">
                {students.map((student) => {
                  const profileMeta = getProfileStatusMeta(
                    student.profileVerification?.status
                  );
                  const lowPoints = (student.pointsTotal ?? 0) < filters.threshold;
                  const pending = student.pendingPointsCount > 0;
                  return (
                    <Link
                      key={student.id}
                      to={`/proctor/students/${student.id}`}
                      className="block rounded-2xl border border-line bg-card p-4 space-y-2 hover:border-accent/40 focus-visible:outline-2 focus-visible:outline-accent"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-bold text-ink truncate">{student.name}</div>
                          <div className="text-[10px] text-muted truncate">{student.email}</div>
                          <div className="text-[10px] text-muted font-mono">{student.rollNo || "No USN"}</div>
                        </div>
                        <div className="text-right">
                          <div className="text-lg font-black text-accent tabular-nums">
                            {student.pointsTotal ?? 0}
                          </div>
                          <div className="text-[10px] text-muted">points</div>
                        </div>
                      </div>
                      <div className="text-[11px] text-muted">
                        {student.branch || "--"} · Year {student.year ?? "--"} · Sec {student.section || "--"}
                      </div>
                      <div className="flex flex-wrap gap-1">
                        <VerificationBadge label={profileMeta.label} tone={profileMeta.tone} />
                        {lowPoints && <VerificationBadge label="Low points" tone="warning" />}
                        {pending && (
                          <VerificationBadge
                            label={`${student.pendingPointsCount} pending`}
                            tone="warning"
                          />
                        )}
                      </div>
                    </Link>
                  );
                })}
              </div>

              <div className="mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-[11px] text-muted" aria-live="polite">
                  Page {pagination.page} of {Math.max(1, pagination.totalPages)} ·{" "}
                  {pagination.total} students
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => updateFilters({ page: filters.page - 1 })}
                    disabled={filters.page <= 1 || studentsLoading}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-line text-[11px] font-bold text-ink hover:border-accent disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-accent"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                    Previous
                  </button>
                  <button
                    type="button"
                    onClick={() => updateFilters({ page: filters.page + 1 })}
                    disabled={filters.page >= pagination.totalPages || studentsLoading}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-line text-[11px] font-bold text-ink hover:border-accent disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-accent"
                  >
                    Next
                    <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
