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

// Club Lead approval endpoints (per API.md)
router.get("/club-leads/pending", getPendingClubLeads);
router.post("/club-leads/:id/approve", approveClubLead);
router.post("/club-leads/:id/reject", rejectClubLead);
router.post("/club-leads/:id/suspend", suspendClubLead);

export default router;

