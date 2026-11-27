import express from "express";
import { authenticate, requireRole } from "../middleware/auth.js";
import { proctorRateLimiter } from "../middleware/rateLimiter.js";
import {
  getProctorSummary,
  getProctorStudents,
  getProctorStudentById,
  verifyStudentProfile,
  verifyPointsLedger,
} from "../controllers/proctor.controller.js";

const router = express.Router();

// Enforce authentication, role proctor, and rate limiting across all /api/proctor routes
router.use(authenticate, requireRole("proctor"), proctorRateLimiter);

router.get("/summary", getProctorSummary);
router.get("/students", getProctorStudents);
router.get("/students/:id", getProctorStudentById);
router.patch("/students/:id/profile-verification", verifyStudentProfile);
router.patch("/points/:ledgerId/verification", verifyPointsLedger);

export default router;
