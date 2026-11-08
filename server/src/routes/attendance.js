import express from "express";
import { authenticate, requireRole } from "../middleware/auth.js";
import { audit } from "../middleware/audit.js";
import { createScanRateLimiter } from "../middleware/rateLimiter.js";
import { scanAttendance } from "../controllers/attendance.controller.js";

const router = express.Router();

router.use(authenticate);

const scanLimiter = createScanRateLimiter();

// QR Attendance scan endpoint (club_lead, admin)
router.post(
  "/scan",
  requireRole("club_lead", "admin"),
  scanLimiter,
  audit(
    "SCAN_ATTENDANCE",
    "Registration",
    (_req, _res, data) => data?.data?.registrationId,
    (req) => ({
      eventId: req.body?.eventId,
    })
  ),
  scanAttendance
);

export default router;

