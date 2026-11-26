import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  ALLOWED_BRANCHES,
  ALLOWED_SECTIONS,
  isValidUsn,
  normalizeUsn,
  validateBranch,
  validateSection,
} from "./academic.js";

describe("Academic constants & validation helpers", () => {
  it("exports canonical branches and sections", () => {
    assert.equal(ALLOWED_BRANCHES.includes("CSE"), true);
    assert.equal(ALLOWED_BRANCHES.includes("Biotech"), true);
    assert.equal(ALLOWED_BRANCHES.includes("OTHER"), true);
    assert.deepEqual(ALLOWED_SECTIONS, ["A", "B", "C", "D", "E", "F", "G", "H"]);
  });

  describe("isValidUsn & normalizeUsn", () => {
    it("accepts valid BMSCE USN patterns (case-insensitive)", () => {
      assert.equal(isValidUsn("1BM23CS001"), true);
      assert.equal(isValidUsn("1bm23cs001"), true);
      assert.equal(isValidUsn("1BM22IS045"), true);
      assert.equal(isValidUsn("1BM24AI010"), true);
      assert.equal(isValidUsn("1BM23ME401"), true);
    });

    it("rejects invalid USN formats", () => {
      assert.equal(isValidUsn("2BM23CS001"), false);
      assert.equal(isValidUsn("1BM23"), false);
      assert.equal(isValidUsn("1BM23C001"), false);
      assert.equal(isValidUsn(""), false);
      assert.equal(isValidUsn(null), false);
      assert.equal(isValidUsn({}), false);
    });

    it("normalizes USN to uppercase and trimmed string", () => {
      assert.equal(normalizeUsn("  1bm23cs089  "), "1BM23CS089");
      assert.equal(normalizeUsn(null), "");
    });
  });

  describe("validateBranch", () => {
    it("validates case-insensitively and returns canonical branch name", () => {
      assert.equal(validateBranch("cse"), "CSE");
      assert.equal(validateBranch("  CSE  "), "CSE");
      assert.equal(validateBranch("biotech"), "Biotech");
      assert.equal(validateBranch("other"), "OTHER");
    });

    it("returns null for unknown branches", () => {
      assert.equal(validateBranch("Astronautics"), null);
      assert.equal(validateBranch(""), null);
      assert.equal(validateBranch(null), null);
    });
  });

  describe("validateSection", () => {
    it("validates 1 to 3 alphanumeric characters and uppercases", () => {
      assert.equal(validateSection("a"), "A");
      assert.equal(validateSection("b"), "B");
      assert.equal(validateSection("  c  "), "C");
      assert.equal(validateSection("1"), "1");
      assert.equal(validateSection("cs1"), "CS1");
    });

    it("returns null for invalid sections", () => {
      assert.equal(validateSection(""), null);
      assert.equal(validateSection("TOOLONG"), null);
      assert.equal(validateSection("A@B"), null);
      assert.equal(validateSection(null), null);
    });
  });
});
