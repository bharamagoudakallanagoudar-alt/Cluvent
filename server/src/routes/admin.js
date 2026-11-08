import express from "express";
import { authenticate, requireRole } from "../middleware/auth.js";
import {
  getPendingClubLeads,
  approveClubLead,
  rejectClubLead,
  suspendClubLead,
} from "../controllers/admin.controller.js";

const router = express.Router();

// Enforce authentication and admin role across all /api/admin routes
router.use(authenticate, requireRole("admin"));

// Club Lead approval endpoints
router.get("/club-leads/pending", getPendingClubLeads);
router.route("/club-leads/:id/approve").put(approveClubLead).post(approveClubLead);
router.route("/club-leads/:id/reject").put(rejectClubLead).post(rejectClubLead);
router.route("/club-leads/:id/suspend").put(suspendClubLead).post(suspendClubLead);

export default router;
