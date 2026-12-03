import express from "express";
import {
  register,
  login,
  getMe,
  googleLogin,
  completeProfile,
  forgotPassword,
  resetPassword,
} from "../controllers/auth.controller.js";
import { authenticate } from "../middleware/auth.js";
import {
  createAuthRateLimiter,
  createGoogleAuthRateLimiter,
  createForgotPasswordIpLimiter,
  createForgotPasswordEmailLimiter,
} from "../middleware/rateLimiter.js";

const router = express.Router();
const authLimiter = createAuthRateLimiter();
const googleAuthLimiter = createGoogleAuthRateLimiter();
const forgotPasswordIpLimiter = createForgotPasswordIpLimiter();
const forgotPasswordEmailLimiter = createForgotPasswordEmailLimiter();

router.post("/register", authLimiter, register);
router.post("/login", authLimiter, login);
router.post("/google", googleAuthLimiter, googleLogin);
router.post(
  "/forgot-password",
  forgotPasswordIpLimiter,
  forgotPasswordEmailLimiter,
  forgotPassword
);
router.post("/reset-password", authLimiter, resetPassword);
router.post("/complete-profile", authenticate, completeProfile);
router.get("/me", authenticate, getMe);

export default router;
