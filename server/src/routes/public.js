import { Router } from "express";
import { getPublicEvents } from "../controllers/public.controller.js";
import { createPublicEventsRateLimiter } from "../middleware/rateLimiter.js";

const router = Router();

// Public events endpoint for home page (unauthenticated, rate-limited, cached)
router.get("/events", createPublicEventsRateLimiter(), getPublicEvents);

export default router;

