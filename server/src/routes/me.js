import express from "express";
import { authenticate, requireRole } from "../middleware/auth.js";
import { getMyRegistrations } from "../controllers/registration.controller.js";
import { getMyCertificates } from "../controllers/certificate.controller.js";
import { getMyPoints } from "../controllers/points.controller.js";
import { getMyVolunteerApplications } from "../controllers/volunteer.controller.js";

const router = express.Router();

// Enforce authentication and student role for /api/me endpoints
router.use(authenticate, requireRole("student"));

router.get("/registrations", getMyRegistrations);
router.get("/certificates", getMyCertificates);
router.get("/points", getMyPoints);
router.get("/volunteer-applications", getMyVolunteerApplications);

export default router;
