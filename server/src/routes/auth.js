import express from "express";
import { register, login, getMe, googleLogin, completeProfile } from "../controllers/auth.controller.js";
import { authenticate } from "../middleware/auth.js";
import { createAuthRateLimiter, createGoogleAuthRateLimiter } from "../middleware/rateLimiter.js";

const router = express.Router();
const authLimiter = createAuthRateLimiter();
const googleAuthLimiter = createGoogleAuthRateLimiter();

router.post("/register", authLimiter, register);
router.post("/login", authLimiter, login);
router.post("/google", googleAuthLimiter, googleLogin);
router.post("/complete-profile", authenticate, completeProfile);
router.get("/me", authenticate, getMe);

export default router;
