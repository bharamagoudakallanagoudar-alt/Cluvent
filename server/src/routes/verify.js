import express from "express";
import { createVerifyRateLimiter } from "../middleware/rateLimiter.js";
import { verifyCertificate } from "../controllers/certificate.controller.js";

const router = express.Router();
const verifyLimiter = createVerifyRateLimiter();

// Public verification route
router.get("/:verificationId", verifyLimiter, verifyCertificate);

export default router;

