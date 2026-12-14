import mongoose from "mongoose";
import Event from "../models/Event.js";
import User from "../models/User.js";
import PointsLedger from "../models/PointsLedger.js";
import VolunteerApplication from "../models/VolunteerApplication.js";
import AuditLog from "../models/AuditLog.js";
import { approveVolunteerApplication } from "../services/volunteerApplication.service.js";
import { creditPointsAtomically } from "../services/points.service.js";

const validId = (id) => mongoose.Types.ObjectId.isValid(id);

async function ownedEvent(req, res) {
  if (!validId(req.params.id)) {
    res.status(400).json({ success: false, code: "INVALID_EVENT_ID", message: "Invalid event ID" });
    return null;
  }
  const event = await Event.findById(req.params.id);
  if (!event || (req.user.role === "club_lead" && event.clubId.toString() !== req.user.clubId?.toString())) {
    res.status(404).json({ success: false, code: "EVENT_NOT_FOUND", message: "Event not found" });
    return null;
  }
  return event;
}

export async function applyToVolunteer(eventReq, res, next) {
  try {
    const event = await ownedEvent(eventReq, res);
    if (!event) return;
    if (!event.volunteerRecruitment?.enabled || event.status !== "approved" ||
      (event.volunteerRecruitment.deadline && event.volunteerRecruitment.deadline <= new Date())) {
      return res.status(409).json({ success: false, code: "VOLUNTEER_APPLICATIONS_CLOSED", message: "Volunteer applications are closed" });
    }
    if (!event.activityCategorySnapshot?.options?.some((option) => option.optionKey === "EVENT_VOLUNTEER")) {
      return res.status(409).json({ success: false, code: "VOLUNTEER_POINTS_UNAVAILABLE", message: "This event has no frozen volunteer points option" });
    }
    const role = eventReq.body?.role || "Volunteer";
    if (typeof role !== "string" || role.trim().length < 1 || role.trim().length > 80 ||
      (event.volunteerRecruitment.roles?.length && !event.volunteerRecruitment.roles.includes(role.trim()))) {
      return res.status(400).json({ success: false, code: "INVALID_VOLUNTEER_ROLE", message: "Choose a valid volunteer role" });
    }
    try {
      const application = await VolunteerApplication.create({ eventId: event._id, userId: eventReq.user.id, role: role.trim() });
      await AuditLog.create({ actorId: eventReq.user.id, role: "student", action: "volunteer_application_created", targetType: "volunteer_application", targetId: application._id, details: { eventId: event._id } });
      return res.status(201).json({ success: true, data: { application } });
    } catch (error) {
      if (error.code === 11000) return res.status(409).json({ success: false, code: "VOLUNTEER_APPLICATION_EXISTS", message: "You already applied to volunteer for this event" });
      throw error;
    }
  } catch (error) { next(error); }
}

export async function getMyVolunteerApplications(req, res, next) {
  try {
    const applications = await VolunteerApplication.find({ userId: req.user.id })
      .populate("eventId", "title startTime endTime status clubId").sort({ createdAt: -1 }).lean();
    return res.status(200).json({ success: true, data: { applications } });
  } catch (error) { next(error); }
}

export async function getEventVolunteerRoster(req, res, next) {
  try {
    const event = await ownedEvent(req, res);
    if (!event) return;
    const applications = await VolunteerApplication.find({ eventId: event._id })
      .populate("userId", "name branch year rollNo")
      .select("eventId userId role status createdAt reviewedAt attendanceStatus hoursWorked pointsLedgerId")
      .sort({ createdAt: 1 }).lean();

    const ledgerIds = applications
      .map((application) => application.pointsLedgerId)
      .filter(Boolean);
    const ledgerRows = ledgerIds.length
      ? await PointsLedger.find({ _id: { $in: ledgerIds } })
        .select("_id verification.status")
        .lean()
      : [];
    const verificationByLedgerId = new Map(
      ledgerRows.map((ledger) => [String(ledger._id), ledger.verification?.status])
    );

    const applicationsWithPointsStatus = applications.map((application) => {
      const verificationStatus = application.pointsLedgerId
        ? verificationByLedgerId.get(String(application.pointsLedgerId))
        : null;
      const pointsVerificationStatus = !application.pointsLedgerId
        ? "not_proposed"
        : verificationStatus === "verified" || verificationStatus === "rejected"
          ? verificationStatus
          : "pending";

      return { ...application, pointsVerificationStatus };
    });

    return res.status(200).json({ success: true, data: { applications: applicationsWithPointsStatus } });
  } catch (error) { next(error); }
}

export async function reviewVolunteerApplication(req, res, next) {
  try {
    const event = await ownedEvent(req, res);
    if (!event) return;
    const { applicationId } = req.params;
    if (!validId(applicationId)) return res.status(400).json({ success: false, code: "INVALID_APPLICATION_ID", message: "Invalid application ID" });
    const { decision } = req.body || {};
    if (!["approve", "reject"].includes(decision)) return res.status(400).json({ success: false, code: "INVALID_REVIEW_DECISION", message: "decision must be approve or reject" });
    const application = await VolunteerApplication.findOne({ _id: applicationId, eventId: event._id });
    if (!application) return res.status(404).json({ success: false, code: "APPLICATION_NOT_FOUND", message: "Application not found" });
    if (decision === "approve") {
      const result = await approveVolunteerApplication({ applicationId, eventId: event._id, reviewerId: req.user.id });
      if (!result.approved) return res.status(result.reason === "APPLICATION_NOT_FOUND" ? 404 : 409).json({ success: false, code: result.reason, message: result.reason === "VOLUNTEER_SLOTS_FULL_OR_CLOSED" ? "No volunteer slots are available" : "Application is no longer pending" });
      await AuditLog.create({ actorId: req.user.id, role: req.user.role, action: "volunteer_application_approved", targetType: "volunteer_application", targetId: applicationId, details: { eventId: event._id } });
      return res.status(200).json({ success: true, data: { application: result.application } });
    }
    const rejected = await VolunteerApplication.findOneAndUpdate({ _id: applicationId, eventId: event._id, status: "pending" }, { $set: { status: "rejected", reviewedBy: req.user.id, reviewedAt: new Date() } }, { new: true });
    if (!rejected) return res.status(409).json({ success: false, code: "APPLICATION_NOT_PENDING", message: "Application is no longer pending" });
    await AuditLog.create({ actorId: req.user.id, role: req.user.role, action: "volunteer_application_rejected", targetType: "volunteer_application", targetId: applicationId, details: { eventId: event._id } });
    return res.status(200).json({ success: true, data: { application: rejected } });
  } catch (error) { next(error); }
}

export async function markVolunteerAttendance(req, res, next) {
  try {
    const event = await ownedEvent(req, res);
    if (!event) return;
    const { applicationId } = req.params;
    const { attendanceStatus, hoursWorked } = req.body || {};
    if (!validId(applicationId)) return res.status(400).json({ success: false, code: "INVALID_APPLICATION_ID", message: "Invalid application ID" });
    if (!["attended", "absent"].includes(attendanceStatus) || (hoursWorked !== undefined && (!Number.isFinite(hoursWorked) || hoursWorked < 0 || hoursWorked > 24))) return res.status(400).json({ success: false, code: "INVALID_VOLUNTEER_ATTENDANCE", message: "Provide attended/absent and hours from 0 to 24" });
    const application = await VolunteerApplication.findOneAndUpdate({ _id: applicationId, eventId: event._id, status: "approved" }, { $set: { attendanceStatus, hoursWorked: attendanceStatus === "attended" ? (hoursWorked ?? 0) : null } }, { new: true });
    if (!application) return res.status(404).json({ success: false, code: "APPLICATION_NOT_FOUND", message: "Approved application not found" });
    await AuditLog.create({ actorId: req.user.id, role: req.user.role, action: "volunteer_attendance_recorded", targetType: "volunteer_application", targetId: applicationId, details: { eventId: event._id, attendanceStatus, hoursWorked: application.hoursWorked } });
    return res.status(200).json({ success: true, data: { application } });
  } catch (error) { next(error); }
}

export async function proposeVolunteerPoints(req, res, next) {
  try {
    const event = await ownedEvent(req, res);
    if (!event) return;
    const { applicationId } = req.params;
    if (!validId(applicationId)) return res.status(400).json({ success: false, code: "INVALID_APPLICATION_ID", message: "Invalid application ID" });
    const application = await VolunteerApplication.findOne({ _id: applicationId, eventId: event._id, status: "approved", attendanceStatus: "attended" });
    if (!application) return res.status(404).json({ success: false, code: "APPLICATION_NOT_FOUND", message: "Attended volunteer application not found" });
    if (application.pointsLedgerId) return res.status(409).json({ success: false, code: "VOLUNTEER_POINTS_ALREADY_PROPOSED", message: "Volunteer points were already proposed" });
    if (event.endTime > new Date()) return res.status(409).json({ success: false, code: "VOLUNTEER_EVENT_NOT_ENDED", message: "Volunteer points can be proposed after the event ends" });
    const snapshot = event.activityCategorySnapshot;
    const option = snapshot?.options?.find((item) => item.optionKey === "EVENT_VOLUNTEER");
    if (!option) return res.status(409).json({ success: false, code: "VOLUNTEER_POINTS_UNAVAILABLE", message: "Frozen volunteer points option is unavailable" });
    const user = await User.findById(application.userId);
    const result = await creditPointsAtomically({
      userId: application.userId, eventId: event._id, sourceType: "volunteer",
      volunteerApplicationId: application._id, hoursWorkedSnapshot: application.hoursWorked,
      role: "EVENT_VOLUNTEER", categoryCode: snapshot.categoryCode,
      categoryGroup: snapshot.group, categoryMaxPoints: snapshot.categoryMaxPoints || 20,
      nominalPoints: option.points, actorId: req.user.id,
    });
    const updated = await VolunteerApplication.findOneAndUpdate(
      { _id: application._id, pointsLedgerId: null }, { $set: { pointsLedgerId: result.ledgerEntry._id } }, { new: true }
    );
    if (!updated && result.ledgerEntry) return res.status(409).json({ success: false, code: "VOLUNTEER_POINTS_ALREADY_PROPOSED", message: "Volunteer points were already proposed" });
    await AuditLog.create({ actorId: req.user.id, role: req.user.role, action: "volunteer_points_proposed", targetType: "points_ledger", targetId: result.ledgerEntry._id, details: { eventId: event._id, applicationId, userId: user?._id, hoursWorked: application.hoursWorked, points: result.pointsCredited } });
    return res.status(201).json({ success: true, data: { ledgerEntry: result.ledgerEntry } });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ success: false, code: "VOLUNTEER_POINTS_ALREADY_PROPOSED", message: "Volunteer points were already proposed" });
    next(error);
  }
}
