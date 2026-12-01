import express from "express";
import { authenticate, requireRole } from "../middleware/auth.js";
import { dashboardReadRateLimiter } from "../middleware/rateLimiter.js";
import { getClubSummary } from "../controllers/club.controller.js";

const router = express.Router();

router.use(authenticate, requireRole("club_lead"), dashboardReadRateLimiter);

router.get("/summary", getClubSummary);

export default router;
