import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, jest } from "@jest/globals";
import request from "supertest";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import { MongoMemoryServer } from "mongodb-memory-server";
import app from "../app.js";
import User from "../models/User.js";
import Club from "../models/Club.js";
import Venue from "../models/Venue.js";
import Event from "../models/Event.js";
import VolunteerApplication from "../models/VolunteerApplication.js";
import PointsLedger from "../models/PointsLedger.js";
import ProctorAssignment from "../models/ProctorAssignment.js";
import AuditLog from "../models/AuditLog.js";

describe("Volunteer application APIs", () => {
  let mongoServer;
  let club, otherClub, venue, lead, otherLead, student, admin, proctor, event;
  const secret = "volunteer_api_test_secret_longer_than_32_chars";
  const tokenFor = (user) => jwt.sign({ id: user._id.toString(), role: user.role, clubId: user.clubId?.toString() }, secret);
  let leadToken, otherLeadToken, studentToken, proctorToken;

  beforeAll(async () => {
    process.env.JWT_SECRET = secret;
    process.env.NODE_ENV = "test";
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
    await VolunteerApplication.init();
    [club, otherClub, venue] = await Promise.all([
      Club.create({ name: "Volunteer API Club" }), Club.create({ name: "Other Volunteer Club" }),
      Venue.create({ name: "Volunteer API Hall", capacity: 100, active: true }),
    ]);
    [lead, otherLead, student, admin, proctor] = await Promise.all([
      User.create({ name: "Lead", email: "lead.vol.api@bmsce.ac.in", passwordHash: "hash", role: "club_lead", clubId: club._id, accountStatus: "active" }),
      User.create({ name: "Other Lead", email: "other.lead.vol.api@bmsce.ac.in", passwordHash: "hash", role: "club_lead", clubId: otherClub._id, accountStatus: "active" }),
      User.create({ name: "Student", email: "student.vol.api@bmsce.ac.in", passwordHash: "hash", role: "student", branch: "CSE", year: 2, section: "A", rollNo: "1BM22CS991", accountStatus: "active" }),
      User.create({ name: "Admin", email: "admin.vol.api@bmsce.ac.in", passwordHash: "hash", role: "admin", accountStatus: "active" }),
      User.create({ name: "Proctor", email: "proctor.vol.api@bmsce.ac.in", passwordHash: "hash", role: "proctor", accountStatus: "active" }),
    ]);
    leadToken = tokenFor(lead); otherLeadToken = tokenFor(otherLead); studentToken = tokenFor(student); proctorToken = tokenFor(proctor);
  }, 30000);

  afterAll(async () => { await mongoose.disconnect(); await mongoServer.stop(); });
  afterEach(() => { jest.restoreAllMocks(); });
  beforeEach(async () => {
    await Promise.all([Event.deleteMany({}), VolunteerApplication.deleteMany({}), PointsLedger.deleteMany({})]);
    event = await Event.create({
      clubId: club._id, title: "Volunteer API Event", category: "Technical", venueId: venue._id,
      startTime: new Date(Date.now() - 7200000), endTime: new Date(Date.now() - 3600000),
      registrationDeadline: new Date(Date.now() - 8000000), seatLimit: 50, status: "approved", createdBy: lead._id,
      activityCategorySnapshot: { categoryCode: "COLLEGE_FESTS", group: "college_events", categoryMaxPoints: 20, options: [{ optionKey: "EVENT_VOLUNTEER", name: "Event volunteer", points: 10 }] },
      volunteerRecruitment: { enabled: true, required: 2, roles: ["Setup"], deadline: new Date(Date.now() + 60000) },
    });
  });

  it("student applies, sees own application, and duplicate application returns its planned code", async () => {
    const applied = await request(app).post(`/api/events/${event.id}/volunteer-applications`).set("Authorization", `Bearer ${studentToken}`).send({ role: "Setup" });
    expect(applied.status).toBe(201);
    const mine = await request(app).get("/api/me/volunteer-applications").set("Authorization", `Bearer ${studentToken}`);
    expect(mine.status).toBe(200);
    expect(mine.body.data.applications).toHaveLength(1);
    const duplicate = await request(app).post(`/api/events/${event.id}/volunteer-applications`).set("Authorization", `Bearer ${studentToken}`).send({ role: "Setup" });
    expect(duplicate.status).toBe(409); expect(duplicate.body.code).toBe("VOLUNTEER_APPLICATION_EXISTS");
  });

  it("enforces role guards, ownership 404, and private applicant fields on the lead roster", async () => {
    await VolunteerApplication.create({ eventId: event._id, userId: student._id, role: "Setup" });
    const forbidden = await request(app).get(`/api/events/${event.id}/volunteer-applications`).set("Authorization", `Bearer ${studentToken}`);
    expect(forbidden.status).toBe(403);
    const foreign = await request(app).get(`/api/events/${event.id}/volunteer-applications`).set("Authorization", `Bearer ${otherLeadToken}`);
    expect(foreign.status).toBe(404); expect(foreign.body.code).toBe("EVENT_NOT_FOUND");
    const roster = await request(app).get(`/api/events/${event.id}/volunteer-applications`).set("Authorization", `Bearer ${leadToken}`);
    expect(roster.status).toBe(200);
    expect(roster.body.data.applications[0].userId).toMatchObject({ name: "Student", branch: "CSE", year: 2, rollNo: "1BM22CS991" });
    expect(roster.body.data.applications[0].userId.email).toBeUndefined();
    const rejectedApplicant = await User.create({ name: "Second Student", email: "student2.vol.api@bmsce.ac.in", passwordHash: "hash", role: "student", accountStatus: "active" });
    const rejectedApp = await VolunteerApplication.create({ eventId: event._id, userId: rejectedApplicant._id });
    const rejected = await request(app).patch(`/api/events/${event.id}/volunteer-applications/${rejectedApp.id}/review`).set("Authorization", `Bearer ${leadToken}`).send({ decision: "reject" });
    expect(rejected.status).toBe(200); expect(rejected.body.data.application.status).toBe("rejected");
  });

  it("returns only volunteer points verification states using one projected lookup for the roster", async () => {
    const roles = ["Pending Role", "Verified Role", "Rejected Role", "Unproposed Role"];
    const applicants = await Promise.all(roles.map((role, index) => User.create({
      name: `Roster Student ${index + 1}`,
      email: `roster.student.${index + 1}@bmsce.ac.in`,
      passwordHash: "hash",
      role: "student",
      accountStatus: "active",
    })));
    const applications = await Promise.all(applicants.map((applicant, index) => VolunteerApplication.create({
      eventId: event._id,
      userId: applicant._id,
      role: roles[index],
    })));

    const ledgerStates = [
      { application: applications[0], verification: "pending", status: "credited" },
      { application: applications[1], verification: "verified", status: "credited" },
      // Proctor rejection revokes the ledger row but keeps verification.status rejected.
      { application: applications[2], verification: "rejected", status: "revoked" },
    ];
    const ledgerEntries = await Promise.all(ledgerStates.map(({ application, verification, status }) =>
      PointsLedger.create({
        userId: application.userId,
        eventId: event._id,
        sourceType: "volunteer",
        volunteerApplicationId: application._id,
        role: "EVENT_VOLUNTEER",
        categoryCode: "COLLEGE_FESTS",
        categoryGroup: "college_events",
        nominalPoints: 987654,
        points: 987654,
        status,
        verification: { status: verification, by: proctor._id, note: "PRIVATE_TEST_NOTE" },
      })
    ));
    await Promise.all(ledgerEntries.map((ledger, index) =>
      VolunteerApplication.updateOne({ _id: applications[index]._id }, { $set: { pointsLedgerId: ledger._id } })
    ));

    const ledgerFindSpy = jest.spyOn(PointsLedger, "find");
    const roster = await request(app)
      .get(`/api/events/${event.id}/volunteer-applications`)
      .set("Authorization", `Bearer ${leadToken}`);

    expect(roster.status).toBe(200);
    expect(ledgerFindSpy).toHaveBeenCalledTimes(1);
    expect(ledgerFindSpy.mock.calls[0][0]._id.$in.map(String).sort()).toEqual(
      ledgerEntries.map((ledger) => String(ledger._id)).sort()
    );
    expect(ledgerFindSpy.mock.results[0].value._fields).toEqual({
      _id: 1,
      "verification.status": 1,
    });

    const rosterByRole = new Map(roster.body.data.applications.map((application) => [application.role, application]));
    expect(rosterByRole.get("Pending Role").pointsVerificationStatus).toBe("pending");
    expect(rosterByRole.get("Verified Role").pointsVerificationStatus).toBe("verified");
    expect(rosterByRole.get("Rejected Role").pointsVerificationStatus).toBe("rejected");
    expect(rosterByRole.get("Unproposed Role").pointsVerificationStatus).toBe("not_proposed");

    const responseText = JSON.stringify(roster.body.data.applications);
    expect(responseText).not.toContain("987654");
    expect(responseText).not.toContain(String(proctor._id));
    expect(responseText).not.toContain("PRIVATE_TEST_NOTE");
    for (const application of roster.body.data.applications) {
      expect(application.userId.email).toBeUndefined();
      expect(application.points).toBeUndefined();
      expect(application.verification).toBeUndefined();
      expect(application.pointsVerificationStatus).toMatch(/^(not_proposed|pending|verified|rejected)$/);
    }
  });

  it("reviews applications, records attendance, and proposes frozen volunteer points", async () => {
    const application = await VolunteerApplication.create({ eventId: event._id, userId: student._id, role: "Setup" });
    const reviewed = await request(app).patch(`/api/events/${event.id}/volunteer-applications/${application.id}/review`).set("Authorization", `Bearer ${leadToken}`).send({ decision: "approve" });
    expect(reviewed.status).toBe(200); expect(reviewed.body.data.application.status).toBe("approved");
    const attendance = await request(app).patch(`/api/events/${event.id}/volunteer-applications/${application.id}/attendance`).set("Authorization", `Bearer ${leadToken}`).send({ attendanceStatus: "attended", hoursWorked: 3 });
    expect(attendance.status).toBe(200); expect(attendance.body.data.application.hoursWorked).toBe(3);
    const proposed = await request(app).post(`/api/events/${event.id}/volunteer-applications/${application.id}/points`).set("Authorization", `Bearer ${leadToken}`);
    expect(proposed.status).toBe(201);
    expect(proposed.body.data.ledgerEntry).toMatchObject({ sourceType: "volunteer", points: 10, hoursWorkedSnapshot: 3 });
    expect(proposed.body.data.ledgerEntry.verification.status).toBe("pending");
    expect((await PointsLedger.findOne({ volunteerApplicationId: application._id })).points).toBe(10);
    const duplicate = await request(app).post(`/api/events/${event.id}/volunteer-applications/${application.id}/points`).set("Authorization", `Bearer ${leadToken}`);
    expect(duplicate.status).toBe(409); expect(duplicate.body.code).toBe("VOLUNTEER_POINTS_ALREADY_PROPOSED");
  });

  it("validates review and attendance bodies and rejects enabling recruitment without frozen volunteer option", async () => {
    const application = await VolunteerApplication.create({ eventId: event._id, userId: student._id });
    const review = await request(app).patch(`/api/events/${event.id}/volunteer-applications/${application.id}/review`).set("Authorization", `Bearer ${leadToken}`).send({ decision: "maybe" });
    expect(review.status).toBe(400); expect(review.body.code).toBe("INVALID_REVIEW_DECISION");
    const attendance = await request(app).patch(`/api/events/${event.id}/volunteer-applications/${application.id}/attendance`).set("Authorization", `Bearer ${leadToken}`).send({ attendanceStatus: "attended", hoursWorked: 99 });
    expect(attendance.status).toBe(400); expect(attendance.body.code).toBe("INVALID_VOLUNTEER_ATTENDANCE");
    await Event.updateOne({ _id: event._id }, { $set: { activityCategorySnapshot: { categoryCode: "COLLEGE_FESTS", options: [] } } });
    const noOption = await request(app).post(`/api/events/${event.id}/volunteer-applications`).set("Authorization", `Bearer ${studentToken}`).send({ role: "Setup" });
    expect(noOption.status).toBe(409); expect(noOption.body.code).toBe("VOLUNTEER_POINTS_UNAVAILABLE");
    const enableWithoutOption = await request(app).patch(`/api/events/${event.id}`).set("Authorization", `Bearer ${leadToken}`).send({ volunteerRecruitment: { enabled: true, required: 2, roles: ["Setup"] } });
    expect(enableWithoutOption.status).toBe(400); expect(enableWithoutOption.body.code).toBe("VOLUNTEER_POINTS_UNAVAILABLE");
  });

  it("public event mapping exposes only safe recruitment summary; cancellation closes and releases claims", async () => {
    await Event.updateOne({ _id: event._id }, { $set: { approvedApplicationIds: [new mongoose.Types.ObjectId()], startTime: new Date(Date.now() + 3600000), endTime: new Date(Date.now() + 7200000) } });
    const publicResponse = await request(app).get("/api/public/events");
    expect(publicResponse.status).toBe(200);
    const publicEvent = publicResponse.body.data.events.find((item) => item.id === event.id);
    expect(publicEvent.volunteerRecruitment).toMatchObject({ enabled: true, slotsAvailable: 1, roles: ["Setup"] });
    expect(JSON.stringify(publicEvent)).not.toContain("approvedApplicationIds");
    const cancelled = await request(app).delete(`/api/events/${event.id}`).set("Authorization", `Bearer ${leadToken}`);
    expect(cancelled.status).toBe(200);
    expect(cancelled.body.data.event.volunteerRecruitment.enabled).toBe(false);
    expect(cancelled.body.data.event.approvedApplicationIds).toHaveLength(0);
  });

  it("records application/review/attendance/points audit actions and keeps Proctor verification route available", async () => {
    const appRes = await request(app).post(`/api/events/${event.id}/volunteer-applications`).set("Authorization", `Bearer ${studentToken}`).send({ role: "Setup" });
    const appId = appRes.body.data.application._id;
    await request(app).patch(`/api/events/${event.id}/volunteer-applications/${appId}/review`).set("Authorization", `Bearer ${leadToken}`).send({ decision: "approve" });
    await request(app).patch(`/api/events/${event.id}/volunteer-applications/${appId}/attendance`).set("Authorization", `Bearer ${leadToken}`).send({ attendanceStatus: "attended", hoursWorked: 1 });
    const proposed = await request(app).post(`/api/events/${event.id}/volunteer-applications/${appId}/points`).set("Authorization", `Bearer ${leadToken}`);
    await ProctorAssignment.create({ proctorId: proctor._id, branch: "CSE", batch: "22", sections: ["A"], active: true, createdBy: admin._id });
    const verify = await request(app).patch(`/api/proctor/points/${proposed.body.data.ledgerEntry._id}/verification`).set("Authorization", `Bearer ${proctorToken}`).send({ status: "verified" });
    expect(verify.status).toBe(200);
    expect(verify.body.data.ledgerEntry.verification.status).toBe("verified");
    const auditActions = await AuditLog.find({ targetId: { $in: [appId, proposed.body.data.ledgerEntry._id] } }).distinct("action");
    expect(auditActions).toEqual(expect.arrayContaining([
      "volunteer_application_created", "volunteer_application_approved",
      "volunteer_attendance_recorded", "volunteer_points_proposed",
    ]));
  });
});
