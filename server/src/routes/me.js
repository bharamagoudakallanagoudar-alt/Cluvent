import express from "express";
import { authenticate, requireRole } from "../middleware/auth.js";
import { getMyRegistrations } from "../controllers/registration.controller.js";
import { getMyCertificates } from "../controllers/certificate.controller.js";

const router = express.Router();

// Enforce authentication and student role for /api/me endpoints
router.use(authenticate, requireRole("student"));

router.get("/registrations", getMyRegistrations);
router.get("/certificates", getMyCertificates);

export default router;
