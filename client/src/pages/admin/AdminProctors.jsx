import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  createProctor,
  getProctors,
  updateProctorAssignments,
  updateProctorStatus,
} from "../../api/proctorAdmin.js";
import {
  validateAssignments,
  validateProctorForm,
} from "../../utils/proctorValidators.js";
import AssignmentEditor from "../../components/admin/AssignmentEditor.jsx";
import VerificationBadge from "../../components/proctor/VerificationBadge.jsx";
import ModalDialog from "../../components/common/ModalDialog.jsx";
import {
  EmptyState,
  ErrorState,
  ListSkeleton,
} from "../../components/common/AsyncState.jsx";
import { ArrowLeft, Pencil, ShieldCheck, UserPlus, X } from "lucide-react";

const EMPTY_ASSIGNMENT = { branch: "CSE", batch: "", sections: [] };

function overlapMessage(err) {
  const body = err?.data;
  const overlap = body?.data;
  const base = body?.message || err?.message || "Request failed";
  if (!overlap?.hasOverlap) return base;

  const details = [
    overlap.conflictingBranch && `branch ${overlap.conflictingBranch}`,
    overlap.conflictingBatch && `batch ${overlap.conflictingBatch}`,
    overlap.conflictingSection && `section ${overlap.conflictingSection}`,
  ].filter(Boolean);

  return details.length > 0 ? `${base} Conflict: ${details.join(", ")}.` : base;
}

export default function AdminProctors() {
  const [proctors, setProctors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [banner, setBanner] = useState(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    name: "",
    email: "",
    assignments: [{ ...EMPTY_ASSIGNMENT }],
  });
  const [createError, setCreateError] = useState(null);
  const [createBusy, setCreateBusy] = useState(false);

  const [editProctor, setEditProctor] = useState(null);
  const [editAssignments, setEditAssignments] = useState([]);
  const [editError, setEditError] = useState(null);
  const [editBusy, setEditBusy] = useState(false);

  const [statusTarget, setStatusTarget] = useState(null);
  const [statusBusy, setStatusBusy] = useState(false);
  const [statusError, setStatusError] = useState(null);

  const abortRef = useRef(null);
  const requestRef = useRef(0);

  const loadProctors = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const requestId = ++requestRef.current;

    setLoading(true);
    setError(null);

    try {
      const res = await getProctors({ signal: controller.signal });
      if (requestId !== requestRef.current || controller.signal.aborted) return;
      setProctors(Array.isArray(res?.data?.proctors) ? res.data.proctors : []);
    } catch (err) {
      if (requestId !== requestRef.current || controller.signal.aborted) return;
      setError(err?.message ?? "Failed to load proctors");
    } finally {
      if (requestId === requestRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProctors();
    return () => abortRef.current?.abort();
  }, [loadProctors]);

  const resetCreateForm = () => {
    setCreateForm({ name: "", email: "", assignments: [{ ...EMPTY_ASSIGNMENT }] });
    setCreateError(null);
  };

  const handleCreate = async (event) => {
    event.preventDefault();
    const validation = validateProctorForm(createForm);
    if (!validation.valid) {
      setCreateError(validation.error);
      return;
    }

    setCreateBusy(true);
    setCreateError(null);
    setBanner(null);
    try {
      await createProctor(validation.value);
      setCreateOpen(false);
      resetCreateForm();
      setBanner("Proctor created and assignments saved.");
      await loadProctors();
    } catch (err) {
      setCreateError(overlapMessage(err));
    } finally {
      setCreateBusy(false);
    }
  };

  const openEdit = (proctor) => {
    setEditProctor(proctor);
    setEditAssignments(
      proctor.assignments.length > 0
        ? proctor.assignments.map((row) => ({
            branch: row.branch,
            batch: row.batch,
            sections: [...row.sections],
          }))
        : [{ ...EMPTY_ASSIGNMENT }]
    );
    setEditError(null);
  };

  const handleEdit = async () => {
    if (!editProctor) return;
    const validation = validateAssignments(editAssignments);
    if (!validation.valid) {
      setEditError(validation.error);
      return;
    }

    setEditBusy(true);
    setEditError(null);
    setBanner(null);
    try {
      await updateProctorAssignments(editProctor.id, validation.assignments);
      setEditProctor(null);
      setBanner("Assignments updated.");
      await loadProctors();
    } catch (err) {
      setEditError(overlapMessage(err));
    } finally {
      setEditBusy(false);
    }
  };

  const openStatusConfirm = (proctor) => {
    setStatusTarget(proctor);
    setStatusError(null);
  };

  const handleStatusChange = async () => {
    if (!statusTarget) return;
    const nextStatus = statusTarget.accountStatus === "active" ? "suspended" : "active";
    setStatusBusy(true);
    setStatusError(null);
    setBanner(null);
    try {
      await updateProctorStatus(statusTarget.id, nextStatus);
      setStatusTarget(null);
      setBanner(`Proctor ${nextStatus === "active" ? "activated" : "suspended"}.`);
      await loadProctors();
    } catch (err) {
      setStatusError(err?.message ?? "Failed to update proctor status");
    } finally {
      setStatusBusy(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-5">
      <div>
        <Link
          to="/admin"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-accent rounded"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          Back to admin
        </Link>
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mt-3">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-accent">
              Institutional administration
            </span>
            <h1 className="text-2xl sm:text-3xl font-black text-ink mt-0.5">Proctors</h1>
            <p className="text-xs text-muted mt-1 max-w-2xl">
              Create proctor accounts and maintain branch, batch, and section assignments.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setCreateOpen(true);
              resetCreateForm();
              setBanner(null);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-accent text-white text-xs font-bold hover:opacity-95 focus-visible:outline-2 focus-visible:outline-accent"
          >
            <UserPlus className="w-4 h-4" aria-hidden="true" />
            Create proctor
          </button>
        </div>
      </div>

      {banner && (
        <div
          role="status"
          className="rounded-2xl border border-emerald-500/25 bg-emerald-500/10 p-3 text-xs font-semibold text-emerald-700 dark:text-emerald-300"
        >
          {banner}
        </div>
      )}

      {createOpen && (
        <form
          onSubmit={handleCreate}
          className="rounded-3xl border border-line bg-card/60 p-5 sm:p-6 space-y-4"
        >
          <div className="flex items-center justify-between gap-3 pb-2 border-b border-line">
            <h2 className="text-sm font-extrabold text-ink flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-accent" aria-hidden="true" />
              New proctor
            </h2>
            <button
              type="button"
              onClick={() => {
                setCreateOpen(false);
                resetCreateForm();
              }}
              disabled={createBusy}
              aria-label="Close create proctor form"
              className="p-1.5 rounded-lg text-muted hover:text-ink hover:bg-raised disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-accent"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="proctor-name" className="block text-[11px] font-semibold text-ink mb-1">
                Name
              </label>
              <input
                id="proctor-name"
                value={createForm.name}
                onChange={(event) =>
                  setCreateForm((current) => ({ ...current, name: event.target.value }))
                }
                disabled={createBusy}
                className="w-full px-3 py-2 rounded-xl border border-line bg-raised text-xs text-ink focus-visible:outline-2 focus-visible:outline-accent"
                placeholder="Dr. Ada Lovelace"
              />
            </div>
            <div>
              <label htmlFor="proctor-email" className="block text-[11px] font-semibold text-ink mb-1">
                College email
              </label>
              <input
                id="proctor-email"
                type="email"
                value={createForm.email}
                onChange={(event) =>
                  setCreateForm((current) => ({ ...current, email: event.target.value }))
                }
                disabled={createBusy}
                className="w-full px-3 py-2 rounded-xl border border-line bg-raised text-xs text-ink focus-visible:outline-2 focus-visible:outline-accent"
                placeholder="name@bmsce.ac.in"
              />
            </div>
          </div>

          <AssignmentEditor
            assignments={createForm.assignments}
            onChange={(assignments) =>
              setCreateForm((current) => ({ ...current, assignments }))
            }
            disabled={createBusy}
          />

          {createError && (
            <p role="alert" className="text-xs font-semibold text-rose-600 dark:text-rose-400">
              {createError}
            </p>
          )}

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setCreateOpen(false);
                resetCreateForm();
              }}
              disabled={createBusy}
              className="px-3 py-2 rounded-xl border border-line text-xs font-bold text-ink disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-accent"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={createBusy}
              className="px-4 py-2 rounded-xl bg-accent text-white text-xs font-bold disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-accent"
            >
              {createBusy ? "Creating..." : "Create proctor"}
            </button>
          </div>
        </form>
      )}

      <section className="space-y-3" aria-label="Proctor list">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-extrabold text-ink flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-accent" aria-hidden="true" />
            Proctor accounts
          </h2>
          <span className="text-[11px] text-muted">
            {loading ? "Loading..." : `${proctors.length} total`}
          </span>
        </div>

        {error ? (
          <ErrorState message={error} onRetry={loadProctors} />
        ) : loading ? (
          <ListSkeleton rows={4} />
        ) : proctors.length === 0 ? (
          <EmptyState
            title="No proctors yet"
            message="Create the first proctor account to start scoped verification."
          />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {proctors.map((proctor) => {
              const suspended = proctor.accountStatus === "suspended";
              return (
                <article
                  key={proctor.id}
                  className="rounded-2xl border border-line bg-card p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-sm font-extrabold text-ink truncate">{proctor.name}</h3>
                      <div className="text-[11px] text-muted truncate">{proctor.email}</div>
                    </div>
                    <VerificationBadge
                      label={suspended ? "Suspended" : "Active"}
                      tone={suspended ? "danger" : "success"}
                    />
                  </div>

                  <div className="text-[11px] text-muted">
                    <span className="font-bold text-ink">{proctor.studentCount}</span> assigned students
                  </div>

                  <div className="space-y-1.5">
                    {proctor.assignments.length === 0 ? (
                      <div className="text-[11px] text-muted italic">No active assignments</div>
                    ) : (
                      proctor.assignments.map((assignment) => (
                        <div
                          key={assignment.id}
                          className="rounded-xl border border-line bg-raised px-3 py-2 text-[11px]"
                        >
                          <span className="font-bold text-ink">
                            {assignment.branch} · Batch {assignment.batch}
                          </span>
                          <span className="text-muted"> · Sections {assignment.sections.join(", ")}</span>
                        </div>
                      ))
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => openEdit(proctor)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-line text-[11px] font-bold text-ink hover:border-accent focus-visible:outline-2 focus-visible:outline-accent"
                    >
                      <Pencil className="w-3 h-3" aria-hidden="true" />
                      Edit assignments
                    </button>
                    <button
                      type="button"
                      onClick={() => openStatusConfirm(proctor)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-bold focus-visible:outline-2 focus-visible:outline-accent ${
                        suspended
                          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                          : "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300"
                      }`}
                    >
                      {suspended ? "Activate" : "Suspend"}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <ModalDialog
        open={Boolean(editProctor)}
        title="Edit assignments"
        description="Saving replaces this proctor's active assignments. Overlaps with another active proctor are rejected."
        onClose={() => setEditProctor(null)}
        busy={editBusy}
        footer={
          <>
            <button
              type="button"
              onClick={() => setEditProctor(null)}
              disabled={editBusy}
              className="px-3 py-2 rounded-xl border border-line text-xs font-bold text-ink disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-accent"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleEdit}
              disabled={editBusy}
              className="px-4 py-2 rounded-xl bg-accent text-white text-xs font-bold disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-accent"
            >
              {editBusy ? "Saving..." : "Save assignments"}
            </button>
          </>
        }
      >
        <AssignmentEditor
          assignments={editAssignments}
          onChange={setEditAssignments}
          disabled={editBusy}
        />
        {editError && (
          <p role="alert" className="text-xs font-semibold text-rose-600 dark:text-rose-400">
            {editError}
          </p>
        )}
      </ModalDialog>

      <ModalDialog
        open={Boolean(statusTarget)}
        title={statusTarget?.accountStatus === "active" ? "Suspend proctor" : "Activate proctor"}
        description={
          statusTarget?.accountStatus === "active"
            ? "Suspending blocks this proctor from signing in. Assignments stay active so they can be reactivated later."
            : "Activating restores this proctor's access to their existing assignment scope."
        }
        onClose={() => setStatusTarget(null)}
        busy={statusBusy}
        footer={
          <>
            <button
              type="button"
              onClick={() => setStatusTarget(null)}
              disabled={statusBusy}
              className="px-3 py-2 rounded-xl border border-line text-xs font-bold text-ink disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-accent"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleStatusChange}
              disabled={statusBusy}
              className={`px-4 py-2 rounded-xl text-white text-xs font-bold disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-accent ${
                statusTarget?.accountStatus === "active" ? "bg-rose-600" : "bg-emerald-600"
              }`}
            >
              {statusBusy
                ? "Saving..."
                : statusTarget?.accountStatus === "active"
                  ? "Suspend proctor"
                  : "Activate proctor"}
            </button>
          </>
        }
      >
        <div className="text-xs text-muted">
          Account: <span className="font-bold text-ink">{statusTarget?.name}</span>
          {statusTarget?.email ? ` · ${statusTarget.email}` : ""}
        </div>
        {statusError && (
          <p role="alert" className="text-xs font-semibold text-rose-600 dark:text-rose-400">
            {statusError}
          </p>
        )}
      </ModalDialog>
    </div>
  );
}
