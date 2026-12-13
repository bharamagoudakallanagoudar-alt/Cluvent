import express from "express";
import { authenticate, requireRole } from "../middleware/auth.js";
import { audit } from "../middleware/audit.js";
import { registrationRateLimiter, dashboardReadRateLimiter, volunteerMutationRateLimiter } from "../middleware/rateLimiter.js";
import {
  checkConflict,
  createEvent,
  getEvents,
  getEventById,
  getEventOverview,
  updateEvent,
  cancelEvent,
} from "../controllers/event.controller.js";
import {
  registerForEvent,
  cancelRegistration,
} from "../controllers/registration.controller.js";
import {
  getEventAttendance,
  getStudentEventQr,
} from "../controllers/attendance.controller.js";
import { issueEventCertificates } from "../controllers/certificate.controller.js";
import {
  getEventPointsRoster,
  updateEventPointsRoster,
  confirmEventPoints,
} from "../controllers/points.controller.js";
import {
  applyToVolunteer,
  getEventVolunteerRoster,
  reviewVolunteerApplication,
  markVolunteerAttendance,
  proposeVolunteerPoints,
} from "../controllers/volunteer.controller.js";


const router = express.Router();

// Require authentication for all event endpoints
router.use(authenticate);

router.post("/:id/volunteer-applications", requireRole("student"), volunteerMutationRateLimiter, applyToVolunteer);
router.get("/:id/volunteer-applications", requireRole("club_lead", "admin"), getEventVolunteerRoster);
router.patch("/:id/volunteer-applications/:applicationId/review", requireRole("club_lead", "admin"), volunteerMutationRateLimiter, reviewVolunteerApplication);
router.patch("/:id/volunteer-applications/:applicationId/attendance", requireRole("club_lead", "admin"), volunteerMutationRateLimiter, markVolunteerAttendance);
router.post("/:id/volunteer-applications/:applicationId/points", requireRole("club_lead", "admin"), volunteerMutationRateLimiter, proposeVolunteerPoints);

// Public / Authenticated read routes (students, leads, admins)
router.get("/", getEvents);
router.get("/:id", getEventById);

// Venue conflict check (club_lead, admin)
router.post(
  "/check-conflict",
  requireRole("club_lead", "admin"),
  checkConflict
);

// Event creation (club_lead, admin)
router.post(
  "/",
  requireRole("club_lead", "admin"),
  audit(
    "CREATE_EVENT",
    "Event",
    (_req, _res, data) => data?.data?.event?._id,
    (req) => ({
      title: req.body?.title,
      category: req.body?.category,
      venueId: req.body?.venueId,
      startTime: req.body?.startTime,
      endTime: req.body?.endTime,
    })
  ),
  createEvent
);

// Event update (club_lead, admin)
router.put(
  "/:id",
  requireRole("club_lead", "admin"),
  audit(
    "UPDATE_EVENT",
    "Event",
    (req) => req.params.id,
    (req) => req.body
  ),
  updateEvent
);

router.patch(
  "/:id",
  requireRole("club_lead", "admin"),
  audit(
    "UPDATE_EVENT",
    "Event",
    (req) => req.params.id,
    (req) => req.body
  ),
  updateEvent
);

// Event cancellation / soft delete (club_lead, admin)
router.delete(
  "/:id",
  requireRole("club_lead", "admin"),
  audit(
    "CANCEL_EVENT",
    "Event",
    (req) => req.params.id
  ),
  cancelEvent
);

// Attendance roster (club_lead, admin)
router.get(
  "/:id/attendance",
  requireRole("club_lead", "admin"),
  getEventAttendance
);

// Event operational overview (club_lead, admin)
router.get(
  "/:id/overview",
  requireRole("club_lead", "admin"),
  dashboardReadRateLimiter,
  getEventOverview
);

// Points roster (club_lead, admin) - only attended attendees, no email
router.get(
  "/:id/points-roster",
  requireRole("club_lead", "admin"),
  getEventPointsRoster
);

// Update points roster roles (club_lead, admin) - only frozen snapshot roles allowed
router.put(
  "/:id/points-roster",
  requireRole("club_lead", "admin"),
  updateEventPointsRoster
);

// Confirm and credit activity points post-event (club_lead, admin)
router.post(
  "/:id/points/confirm",
  requireRole("club_lead", "admin"),
  confirmEventPoints
);

// Issue certificate for attendee (club_lead, admin)
router.post(
  "/:id/certificates/issue",
  requireRole("club_lead", "admin"),
  audit(
    "ISSUE_CERTIFICATE",
    "Certificate",
    (_req, _res, data) => data?.data?._id,
    (req) => ({
      eventId: req.params?.id,
      registrationId: req.body?.registrationId,
    }),
    { onlyStatusCode: 201 }
  ),
  issueEventCertificates
);

// Student QR code retrieval (student)
router.get(
  "/:id/qr",
  requireRole("student"),
  getStudentEventQr
);

// Event registration & cancellation (student)
router.post(
  "/:id/register",
  requireRole("student"),
  registrationRateLimiter,
  audit(
    "REGISTER_EVENT",
    "Registration",
    (_req, _res, data) => data?.data?.registration?._id
  ),
  registerForEvent
);

router.delete(
  "/:id/register",
  requireRole("student"),
  registrationRateLimiter,
  audit(
    "CANCEL_REGISTRATION",
    "Registration",
    (_req, _res, data) => data?.data?.registration?._id
  ),
  cancelRegistration
);

export default router;
