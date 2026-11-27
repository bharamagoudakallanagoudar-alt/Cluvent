import { useId } from "react";
import { ALLOWED_BRANCHES, ALLOWED_SECTIONS } from "../../constants/academic.js";
import { Plus, Trash2 } from "lucide-react";

export default function AssignmentEditor({ assignments, onChange, disabled = false }) {
  const idPrefix = useId();

  const updateRow = (index, patch) => {
    onChange(assignments.map((row, rowIndex) => (rowIndex === index ? { ...row, ...patch } : row)));
  };

  const toggleSection = (index, section) => {
    const current = assignments[index]?.sections || [];
    const next = current.includes(section)
      ? current.filter((item) => item !== section)
      : [...current, section];
    updateRow(index, { sections: next });
  };

  return (
    <div className="space-y-3">
      {assignments.map((row, index) => {
        const branchId = `${idPrefix}-branch-${index}`;
        const batchId = `${idPrefix}-batch-${index}`;
        return (
          <fieldset
            key={index}
            disabled={disabled}
            className="rounded-2xl border border-line bg-card p-3 space-y-3"
          >
            <legend className="px-1 text-[11px] font-bold text-muted">Assignment {index + 1}</legend>

            <div className="grid grid-cols-1 sm:grid-cols-[1fr_120px_auto] gap-3">
              <div>
                <label htmlFor={branchId} className="block text-[11px] font-semibold text-ink mb-1">
                  Branch
                </label>
                <select
                  id={branchId}
                  value={row.branch}
                  onChange={(event) => updateRow(index, { branch: event.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-line bg-raised text-xs text-ink focus-visible:outline-2 focus-visible:outline-accent"
                >
                  {ALLOWED_BRANCHES.map((branch) => (
                    <option key={branch} value={branch}>
                      {branch}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor={batchId} className="block text-[11px] font-semibold text-ink mb-1">
                  Batch (2 digits)
                </label>
                <input
                  id={batchId}
                  value={row.batch}
                  inputMode="numeric"
                  maxLength={2}
                  placeholder="23"
                  onChange={(event) =>
                    updateRow(index, { batch: event.target.value.replace(/\D/g, "").slice(0, 2) })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-line bg-raised text-xs text-ink tabular-nums focus-visible:outline-2 focus-visible:outline-accent"
                />
              </div>

              <div className="flex items-end">
                <button
                  type="button"
                  onClick={() => onChange(assignments.filter((_, rowIndex) => rowIndex !== index))}
                  disabled={disabled || assignments.length === 1}
                  aria-label={`Remove assignment ${index + 1}`}
                  className="p-2 rounded-xl border border-line text-muted hover:text-rose-500 hover:border-rose-500/30 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-accent"
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div>
              <span className="block text-[11px] font-semibold text-ink mb-1.5">Sections</span>
              <div className="flex flex-wrap gap-1.5">
                {ALLOWED_SECTIONS.map((section) => {
                  const checked = (row.sections || []).includes(section);
                  return (
                    <label
                      key={section}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${
                        checked
                          ? "border-accent bg-accent/10 text-accent"
                          : "border-line bg-card text-muted"
                      } ${disabled ? "opacity-50 cursor-not-allowed" : ""}`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={disabled}
                        onChange={() => toggleSection(index, section)}
                        className="sr-only"
                      />
                      {section}
                    </label>
                  );
                })}
              </div>
            </div>
          </fieldset>
        );
      })}

      <button
        type="button"
        onClick={() =>
          onChange([
            ...assignments,
            { branch: ALLOWED_BRANCHES[0], batch: "", sections: [] },
          ])
        }
        disabled={disabled}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-line text-[11px] font-bold text-muted hover:text-ink disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-accent"
      >
        <Plus className="w-3.5 h-3.5" aria-hidden="true" />
        Add assignment
      </button>
    </div>
  );
}
