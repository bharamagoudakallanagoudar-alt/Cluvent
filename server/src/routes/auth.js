import express from "express";
import { register, login, getMe } from "../controllers/auth.controller.js";
import { authenticate } from "../middleware/auth.js";
import { createAuthRateLimiter } from "../middleware/rateLimiter.js";

const router = express.Router();
const authLimiter = createAuthRateLimiter();

router.post("/register", authLimiter, register);
router.post("/login", authLimiter, login);
router.get("/me", authenticate, getMe);

export default router;
