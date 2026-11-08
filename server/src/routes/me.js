import express from "express";
import { authenticate, requireRole } from "../middleware/auth.js";
import { getMyRegistrations } from "../controllers/registration.controller.js";

const router = express.Router();

// Enforce authentication and student role for /api/me endpoints
router.use(authenticate, requireRole("student"));

router.get("/registrations", getMyRegistrations);

export default router;

