/**
 * Extracts 2-digit batch code from USN (e.g. "1BM23CS001" -> "23").
 * Returns null if USN format is invalid.
 */
export function extractBatchFromUsn(usn) {
  if (typeof usn !== "string") return null;
  const match = usn.trim().toUpperCase().match(/^1BM(\d{2})[A-Z]{2,3}\d{3}$/);
  return match ? match[1] : null;
}

/**
 * Pure helper to verify if a student belongs to a given set of active assignments.
 */
export function isStudentAssignedToProctor(student, assignments) {
  if (!student || student.role !== "student" || !student.rollNo || !student.branch || !student.section) {
    return false;
  }
  if (!Array.isArray(assignments) || assignments.length === 0) {
    return false;
  }

  const batch = extractBatchFromUsn(student.rollNo);
  if (!batch) return false;

  const studentBranch = String(student.branch).trim().toUpperCase();
  const studentSection = String(student.section).trim().toUpperCase();

  return assignments.some((a) => {
    if (a.active === false) return false;
    const aBranch = String(a.branch).trim().toUpperCase();
    if (aBranch !== studentBranch) return false;
    if (String(a.batch).trim() !== batch) return false;
    const sections = Array.isArray(a.sections) ? a.sections.map((s) => String(s).trim().toUpperCase()) : [];
    return sections.includes(studentSection);
  });
}

/**
 * Constructs MongoDB query filter for finding all students assigned to a proctor's active assignments.
 * Per Requirement 5: Uses an anchored, case-sensitive prefix regex on rollNo (no "i" flag).
 */
export function buildProctorStudentMongoFilter(assignments) {
  if (!Array.isArray(assignments) || assignments.length === 0) {
    return { _id: null };
  }

  const activeAssignments = assignments.filter((a) => a.active !== false);
  if (activeAssignments.length === 0) {
    return { _id: null };
  }

  const clauses = activeAssignments.map((a) => ({
    role: "student",
    branch: a.branch,
    rollNo: { $regex: `^1BM${a.batch}` },
    section: { $in: a.sections },
  }));

  return clauses.length === 1 ? clauses[0] : { $or: clauses };
}

/**
 * App-level overlap checker for candidate assignments against existing active assignments.
 * Checks for duplicate sections within candidate assignments themselves, as well as against
 * existing active assignments from other proctors.
 *
 * @param {Array} candidateAssignments - New assignment specs [{ branch, batch, sections: [] }]
 * @param {Array} existingActiveAssignments - Already persisted active assignments
 * @param {string|null} excludeProctorId - Proctor ID to ignore in existing assignments (e.g. for update)
 * @returns {{ hasOverlap: boolean, message?: string, conflictingBranch?: string, conflictingBatch?: string, conflictingSection?: string }}
 */
export function checkAssignmentOverlaps(
  candidateAssignments,
  existingActiveAssignments = [],
  excludeProctorId = null
) {
  if (!Array.isArray(candidateAssignments)) {
    return { hasOverlap: false };
  }

  // 1. Check self-overlap within candidate assignments
  const seenCandidateSections = new Map(); // key: "branch:batch:section"
  for (const cand of candidateAssignments) {
    const branch = String(cand.branch).trim();
    const batch = String(cand.batch).trim();
    const sections = Array.isArray(cand.sections) ? cand.sections : [];

    for (const sec of sections) {
      const normalizedSec = String(sec).trim().toUpperCase();
      const key = `${branch.toUpperCase()}:${batch}:${normalizedSec}`;
      if (seenCandidateSections.has(key)) {
        return {
          hasOverlap: true,
          conflictingBranch: branch,
          conflictingBatch: batch,
          conflictingSection: normalizedSec,
          message: `Duplicate section assignment in request: ${branch} Batch ${batch} Section ${normalizedSec}`,
        };
      }
      seenCandidateSections.set(key, true);
    }
  }

  // 2. Check overlap against existing active assignments
  const excludeIdStr = excludeProctorId ? String(excludeProctorId) : null;

  for (const cand of candidateAssignments) {
    const branch = String(cand.branch).trim().toUpperCase();
    const batch = String(cand.batch).trim();
    const sections = Array.isArray(cand.sections)
      ? cand.sections.map((s) => String(s).trim().toUpperCase())
      : [];

    for (const exist of existingActiveAssignments) {
      if (exist.active === false) continue;
      const existProctorIdStr = exist.proctorId ? String(exist.proctorId) : null;
      if (excludeIdStr && existProctorIdStr === excludeIdStr) continue;

      const existBranch = String(exist.branch).trim().toUpperCase();
      const existBatch = String(exist.batch).trim();
      if (existBranch !== branch || existBatch !== batch) continue;

      const existSections = Array.isArray(exist.sections)
        ? exist.sections.map((s) => String(s).trim().toUpperCase())
        : [];

      for (const sec of sections) {
        if (existSections.includes(sec)) {
          return {
            hasOverlap: true,
            conflictingBranch: branch,
            conflictingBatch: batch,
            conflictingSection: sec,
            conflictingProctorId: exist.proctorId,
            message: `Assignment overlap: ${branch} Batch ${batch} Section ${sec} is already assigned to another active proctor`,
          };
        }
      }
    }
  }

  return { hasOverlap: false };
}
