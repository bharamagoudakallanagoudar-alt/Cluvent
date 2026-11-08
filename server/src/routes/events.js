import express from "express";
import { authenticate, requireRole } from "../middleware/auth.js";
import { checkConflict } from "../controllers/event.controller.js";

const router = express.Router();

// Require authentication and club_lead or admin role for checking conflicts
router.use(authenticate, requireRole("club_lead", "admin"));

router.post("/check-conflict", checkConflict);

export default router;

