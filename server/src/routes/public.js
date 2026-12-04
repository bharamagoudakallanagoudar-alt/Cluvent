import { Router } from "express";
import {
  getPublicEvents,
  getPublicCalendar,
  getPublicStats,
  getPublicClubs,
} from "../controllers/public.controller.js";
import { createPublicEventsRateLimiter } from "../middleware/rateLimiter.js";

const router = Router();

// Public events endpoint for home page (unauthenticated, rate-limited, cached)
router.get("/events", createPublicEventsRateLimiter(), getPublicEvents);

// Public calendar endpoint for month view (unauthenticated, rate-limited, cached)
router.get("/calendar", createPublicEventsRateLimiter(), getPublicCalendar);

// Public aggregate platform counts (unauthenticated, rate-limited, 60s cached)
router.get("/stats", createPublicEventsRateLimiter(), getPublicStats);

// Public clubs showcase without any personal or lead data (unauthenticated, rate-limited, 60s cached)
router.get("/clubs", createPublicEventsRateLimiter(), getPublicClubs);

export default router;

