import { Router } from "express";
import { getPublicEvents, getPublicCalendar } from "../controllers/public.controller.js";
import { createPublicEventsRateLimiter } from "../middleware/rateLimiter.js";

const router = Router();

// Public events endpoint for home page (unauthenticated, rate-limited, cached)
router.get("/events", createPublicEventsRateLimiter(), getPublicEvents);

// Public calendar endpoint for month view (unauthenticated, rate-limited, cached)
router.get("/calendar", createPublicEventsRateLimiter(), getPublicCalendar);

export default router;

