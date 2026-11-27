import { describe, it, expect } from "@jest/globals";
import {
  extractBatchFromUsn,
  isStudentAssignedToProctor,
  buildProctorStudentMongoFilter,
  checkAssignmentOverlaps,
} from "../utils/proctorScope.js";

describe("proctorScope pure utilities", () => {
  describe("extractBatchFromUsn", () => {
    it("extracts 2-digit batch code from valid BMSCE USNs", () => {
      expect(extractBatchFromUsn("1BM23CS001")).toBe("23");
      expect(extractBatchFromUsn("1BM20IS045")).toBe("20");
      expect(extractBatchFromUsn("1bm24ai099")).toBe("24");
      expect(extractBatchFromUsn("1BM21EC100")).toBe("21");
    });

    it("returns null for malformed or non-string USNs", () => {
      expect(extractBatchFromUsn(null)).toBeNull();
      expect(extractBatchFromUsn("")).toBeNull();
      expect(extractBatchFromUsn("USN12345")).toBeNull();
      expect(extractBatchFromUsn("2BM23CS001")).toBeNull();
      expect(extractBatchFromUsn(12345)).toBeNull();
    });
  });

  describe("isStudentAssignedToProctor", () => {
    const assignments = [
      {
        branch: "CSE",
        batch: "23",
        sections: ["A", "B"],
        active: true,
      },
      {
        branch: "AIML",
        batch: "24",
        sections: ["C"],
        active: true,
      },
      {
        branch: "ISE",
        batch: "22",
        sections: ["A"],
        active: false, // inactive assignment
      },
    ];

    it("returns true when student matches branch, batch, and section of active assignment", () => {
      const student1 = {
        role: "student",
        rollNo: "1BM23CS010",
        branch: "CSE",
        section: "A",
      };
      expect(isStudentAssignedToProctor(student1, assignments)).toBe(true);

      const student2 = {
        role: "student",
        rollNo: "1BM24AI005",
        branch: "AIML",
        section: "C",
      };
      expect(isStudentAssignedToProctor(student2, assignments)).toBe(true);
    });

    it("returns false for mismatched section, batch, or branch", () => {
      // Section mismatch
      expect(
        isStudentAssignedToProctor(
          { role: "student", rollNo: "1BM23CS010", branch: "CSE", section: "C" },
          assignments
        )
      ).toBe(false);

      // Batch mismatch
      expect(
        isStudentAssignedToProctor(
          { role: "student", rollNo: "1BM22CS010", branch: "CSE", section: "A" },
          assignments
        )
      ).toBe(false);

      // Branch mismatch
      expect(
        isStudentAssignedToProctor(
          { role: "student", rollNo: "1BM23EC010", branch: "ECE", section: "A" },
          assignments
        )
      ).toBe(false);
    });

    it("returns false if assignment is inactive or student is not a student", () => {
      // Matching inactive assignment
      expect(
        isStudentAssignedToProctor(
          { role: "student", rollNo: "1BM22IS010", branch: "ISE", section: "A" },
          assignments
        )
      ).toBe(false);

      // Non-student role
      expect(
        isStudentAssignedToProctor(
          { role: "club_lead", rollNo: "1BM23CS010", branch: "CSE", section: "A" },
          assignments
        )
      ).toBe(false);
    });
  });

  describe("buildProctorStudentMongoFilter", () => {
    it("returns { _id: null } when assignments array is empty or null", () => {
      expect(buildProctorStudentMongoFilter([])).toEqual({ _id: null });
      expect(buildProctorStudentMongoFilter(null)).toEqual({ _id: null });
    });

    it("constructs anchored case-sensitive regex without 'i' flag for single assignment", () => {
      const assignments = [
        { branch: "CSE", batch: "23", sections: ["A", "B"], active: true },
      ];
      const filter = buildProctorStudentMongoFilter(assignments);
      expect(filter).toEqual({
        role: "student",
        branch: "CSE",
        rollNo: { $regex: "^1BM23" },
        section: { $in: ["A", "B"] },
      });
      expect(filter.rollNo.$regex).not.toContain("i");
    });

    it("constructs $or clauses for multiple active assignments and ignores inactive ones", () => {
      const assignments = [
        { branch: "CSE", batch: "23", sections: ["A"], active: true },
        { branch: "AIML", batch: "24", sections: ["B", "C"], active: true },
        { branch: "ECE", batch: "22", sections: ["A"], active: false },
      ];
      const filter = buildProctorStudentMongoFilter(assignments);
      expect(filter.$or).toBeDefined();
      expect(filter.$or.length).toBe(2);
      expect(filter.$or[0].branch).toBe("CSE");
      expect(filter.$or[1].branch).toBe("AIML");
    });
  });

  describe("checkAssignmentOverlaps", () => {
    it("detects duplicate sections within candidate list", () => {
      const candidates = [
        { branch: "CSE", batch: "23", sections: ["A", "B"] },
        { branch: "CSE", batch: "23", sections: ["B", "C"] },
      ];
      const res = checkAssignmentOverlaps(candidates, []);
      expect(res.hasOverlap).toBe(true);
      expect(res.conflictingSection).toBe("B");
    });

    it("detects section collision with existing active assignment from another proctor", () => {
      const candidates = [{ branch: "CSE", batch: "23", sections: ["A", "B"] }];
      const existing = [
        {
          proctorId: "proctor1",
          branch: "CSE",
          batch: "23",
          sections: ["B", "C"],
          active: true,
        },
      ];
      const res = checkAssignmentOverlaps(candidates, existing, "proctor2");
      expect(res.hasOverlap).toBe(true);
      expect(res.conflictingSection).toBe("B");
    });

    it("allows same section across different batches or branches", () => {
      const candidates = [{ branch: "CSE", batch: "24", sections: ["A"] }];
      const existing = [
        { proctorId: "proctor1", branch: "CSE", batch: "23", sections: ["A"], active: true },
        { proctorId: "proctor2", branch: "AIML", batch: "24", sections: ["A"], active: true },
      ];
      const res = checkAssignmentOverlaps(candidates, existing);
      expect(res.hasOverlap).toBe(false);
    });

    it("ignores assignments of excluded proctorId", () => {
      const candidates = [{ branch: "CSE", batch: "23", sections: ["A", "B"] }];
      const existing = [
        {
          proctorId: "proctor1",
          branch: "CSE",
          batch: "23",
          sections: ["A"],
          active: true,
        },
      ];
      const res = checkAssignmentOverlaps(candidates, existing, "proctor1");
      expect(res.hasOverlap).toBe(false);
    });
  });
});
