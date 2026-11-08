import express from "express";
import { authenticate, requireRole } from "../middleware/auth.js";
import { audit } from "../middleware/audit.js";
import {
  getPendingClubLeads,
  approveClubLead,
  rejectClubLead,
  suspendClubLead,
} from "../controllers/admin.controller.js";

const router = express.Router();

// Enforce authentication and admin role across all /api/admin routes
router.use(authenticate, requireRole("admin"));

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

export default router;
