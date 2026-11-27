import test from "node:test";
import assert from "node:assert/strict";
import {
  NOTE_MAX_LENGTH,
  normalizeAssignment,
  validateAssignment,
  validateAssignments,
  validateNote,
  validatePointsVerification,
  validateProctorForm,
  validateProfileVerification,
  validateThreshold,
} from "./proctorValidators.js";

test("validateNote - trims, enforces max length, and required mode", () => {
  assert.deepEqual(validateNote("  good work  "), { valid: true, value: "good work", error: null });
  assert.deepEqual(validateNote("   "), { valid: true, value: null, error: null });
  assert.equal(validateNote("", { required: true }).valid, false);
  assert.equal(validateNote("x".repeat(NOTE_MAX_LENGTH + 1)).valid, false);
});

test("validateProfileVerification - needs correction requires a note", () => {
  assert.equal(validateProfileVerification({ status: "verified" }).valid, true);
  assert.equal(validateProfileVerification({ status: "needs_correction" }).valid, false);
  const withNote = validateProfileVerification({
    status: "needs_correction",
    note: "Update your USN",
  });
  assert.equal(withNote.valid, true);
  assert.equal(withNote.value, "Update your USN");
  assert.equal(validateProfileVerification({ status: "pending" }).valid, false);
});

test("validatePointsVerification - rejection requires a note", () => {
  assert.equal(validatePointsVerification({ status: "verified" }).valid, true);
  assert.equal(validatePointsVerification({ status: "rejected" }).valid, false);
  assert.equal(
    validatePointsVerification({ status: "rejected", note: "No certificate" }).valid,
    true
  );
  assert.equal(validatePointsVerification({ status: "pending" }).valid, false);
});

test("validateThreshold - whole numbers from 1 to 100 only", () => {
  assert.deepEqual(validateThreshold("25"), { valid: true, value: 25, error: null });
  for (const bad of [0, 101, "2.5", "abc", null]) {
    const result = validateThreshold(bad);
    assert.equal(result.valid, false);
    assert.equal(result.value, 20);
  }
});

test("normalizeAssignment - trims, uppercases, dedupes, and sorts sections", () => {
  const normalized = normalizeAssignment({
    branch: " CSE ",
    batch: " 23 ",
    sections: ["b", "A", " a ", "B", 7],
  });
  assert.deepEqual(normalized, { branch: "CSE", batch: "23", sections: ["A", "B"] });
});

test("validateAssignment - rejects bad branch, batch, or sections", () => {
  assert.equal(validateAssignment({ branch: "CSE", batch: "23", sections: ["A"] }).valid, true);
  assert.equal(validateAssignment({ branch: "XYZ", batch: "23", sections: ["A"] }).valid, false);
  assert.equal(validateAssignment({ branch: "CSE", batch: "2", sections: ["A"] }).valid, false);
  assert.equal(validateAssignment({ branch: "CSE", batch: "23", sections: [] }).valid, false);
  assert.equal(validateAssignment({ branch: "CSE", batch: "23", sections: ["Z"] }).valid, false);
});

test("validateAssignments - rejects duplicate branch+batch rows", () => {
  const result = validateAssignments([
    { branch: "CSE", batch: "23", sections: ["A"] },
    { branch: "CSE", batch: "23", sections: ["B"] },
  ]);
  assert.equal(result.valid, false);
  assert.match(result.error, /Duplicate/);
});

test("validateProctorForm - normalizes email and includes assignments", () => {
  const ok = validateProctorForm({
    name: "  Dr. Rao ",
    email: " RAO@BMSCE.AC.IN ",
    assignments: [{ branch: "ISE", batch: "24", sections: ["a"] }],
  });
  assert.equal(ok.valid, true);
  assert.equal(ok.value.name, "Dr. Rao");
  assert.equal(ok.value.email, "rao@bmsce.ac.in");
  assert.deepEqual(ok.value.assignments, [{ branch: "ISE", batch: "24", sections: ["A"] }]);

  assert.equal(validateProctorForm({ name: "", email: "a@b.c", assignments: [] }).valid, false);
  assert.equal(validateProctorForm({ name: "A", email: "nope", assignments: [] }).valid, false);
});
