import express from "express";
import { authenticate, requireRole } from "../middleware/auth.js";
import { audit } from "../middleware/audit.js";
import { dashboardReadRateLimiter } from "../middleware/rateLimiter.js";
import {
  getPendingClubLeads,
  approveClubLead,
  rejectClubLead,
  suspendClubLead,
  getAdminEventQueue,
  approveEvent,
  rejectEvent,
  getAdminSummary,
  getAdminClubs,
} from "../controllers/admin.controller.js";
import {
  getAdminActivityCategories,
  createActivityCategory,
  updateActivityCategory,
  adjustPoints,
  revokePoints,
} from "../controllers/points.controller.js";
import {
  createProctor,
  getProctors,
  updateProctorAssignments,
  updateProctorStatus,
} from "../controllers/proctorAdmin.controller.js";

const router = express.Router();

// Enforce authentication and admin role across all /api/admin routes
router.use(authenticate, requireRole("admin"));

// Institutional dashboard summary & club directory
router.get("/summary", dashboardReadRateLimiter, getAdminSummary);
router.get("/clubs", dashboardReadRateLimiter, getAdminClubs);

// Club Lead approval endpoints (per API.md)
router.get("/club-leads/pending", getPendingClubLeads);

router.post(
  "/club-leads/:id/approve",
  audit(
    "APPROVE_CLUB_LEAD",
    "User",
    (req) => req.params.id,
    (req) => ({ clubId: req.body?.clubId })
  ),
  approveClubLead
);

router.post(
  "/club-leads/:id/reject",
  audit(
    "REJECT_CLUB_LEAD",
    "User",
    (req) => req.params.id,
    (req) => ({ reason: req.body?.reason })
  ),
  rejectClubLead
);

router.post(
  "/club-leads/:id/suspend",
  audit(
    "SUSPEND_CLUB_LEAD",
    "User",
    (req) => req.params.id,
    () => ({})
  ),
  suspendClubLead
);

// Event approval queue & "Events waiting for arrival" (T8 per API.md and UPDATES.md)
router.get("/pending", getAdminEventQueue);
router.get("/events/pending", getAdminEventQueue);
router.get("/events", getAdminEventQueue);

router.post(
  "/events/:id/approve",
  audit(
    "APPROVE_EVENT",
    "Event",
    (req) => req.params.id,
    () => ({})
  ),
  approveEvent
);

router.post(
  "/events/:id/reject",
  audit(
    "REJECT_EVENT",
    "Event",
    (req) => req.params.id,
    (req) => ({
      reason: typeof req.body?.reason === "string" ? req.body.reason.trim().slice(0, 500) : undefined,
    })
  ),
  rejectEvent
);

// Master Activity Categories (Admin only)
router.get("/activity-categories", getAdminActivityCategories);
router.post("/activity-categories", createActivityCategory);
router.put("/activity-categories/:id", updateActivityCategory);

// Activity Points Adjustment & Revocation (Admin only)
router.post("/points/:id/adjust", adjustPoints);
router.post("/points/:id/revoke", revokePoints);

// Proctor Management (Admin only)
router.post("/proctors", createProctor);
router.get("/proctors", getProctors);
router.put("/proctors/:id/assignments", updateProctorAssignments);
router.patch("/proctors/:id/status", updateProctorStatus);

export default router;

