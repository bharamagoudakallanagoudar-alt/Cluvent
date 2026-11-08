import express from "express";
import { authenticate, requireRole } from "../middleware/auth.js";
import { audit } from "../middleware/audit.js";
import {
  createVenue,
  getVenues,
  getVenueById,
  updateVenue,
  deleteVenue,
} from "../controllers/venue.controller.js";

const router = express.Router();

// Require authentication for all venue endpoints
router.use(authenticate);

// Public / Authenticated read routes
router.get("/", getVenues);
router.get("/:id", getVenueById);

// Admin-only write routes with audit logging
router.post(
  "/",
  requireRole("admin"),
  audit(
    "CREATE_VENUE",
    "Venue",
    (_req, _res, data) => data?.data?.venue?._id || data?.data?.venue?.id,
    (req) => ({
      name: typeof req.body?.name === "string" ? req.body.name.trim() : undefined,
      capacity: req.body?.capacity,
      active: req.body?.active,
    })
  ),
  createVenue
);

router.put(
  "/:id",
  requireRole("admin"),
  audit(
    "UPDATE_VENUE",
    "Venue",
    (req) => req.params.id,
    (req) => ({
      name: typeof req.body?.name === "string" ? req.body.name.trim() : undefined,
      capacity: req.body?.capacity,
      active: req.body?.active,
    })
  ),
  updateVenue
);

router.patch(
  "/:id",
  requireRole("admin"),
  audit(
    "UPDATE_VENUE",
    "Venue",
    (req) => req.params.id,
    (req) => ({
      name: typeof req.body?.name === "string" ? req.body.name.trim() : undefined,
      capacity: req.body?.capacity,
      active: req.body?.active,
    })
  ),
  updateVenue
);

router.delete(
  "/:id",
  requireRole("admin"),
  audit(
    "DELETE_VENUE",
    "Venue",
    (req) => req.params.id,
    (req) => ({
      hard: req.query?.hard === "true",
    })
  ),
  deleteVenue
);

export default router;

