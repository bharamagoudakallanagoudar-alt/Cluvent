import { describe, it, expect, beforeAll, afterAll, beforeEach } from "@jest/globals";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import Event from "../models/Event.js";
import VolunteerApplication from "../models/VolunteerApplication.js";
import User from "../models/User.js";
import Club from "../models/Club.js";
import Venue from "../models/Venue.js";
import { approveVolunteerApplication } from "../services/volunteerApplication.service.js";
import { reconcileVolunteerApprovals } from "../scripts/reconcileVolunteerApprovals.js";

describe("volunteer application slot claims", () => {
  let mongoServer;
  let club;
  let venue;
  let lead;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
    [club, venue] = await Promise.all([
      Club.create({ name: "Volunteer Claims Club" }),
      Venue.create({ name: "Volunteer Claims Venue", capacity: 100, active: true }),
    ]);
    lead = await User.create({
      name: "Volunteer Lead",
      email: "volunteer.claim.lead@bmsce.ac.in",
      passwordHash: "hash",
      role: "club_lead",
      clubId: club._id,
      accountStatus: "active",
    });
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  beforeEach(async () => {
    await Promise.all([Event.deleteMany({}), VolunteerApplication.deleteMany({})]);
  });

  async function createEvent(required) {
    return Event.create({
      clubId: club._id,
      title: "Volunteer claims event",
      category: "Technical",
      venueId: venue._id,
      startTime: new Date(Date.now() + 86400000),
      endTime: new Date(Date.now() + 90000000),
      status: "approved",
      createdBy: lead._id,
      volunteerRecruitment: { enabled: true, required, deadline: new Date(Date.now() + 3600000) },
    });
  }

  it("enforces one application per student and event", async () => {
    const event = await createEvent(2);
    const studentId = new mongoose.Types.ObjectId();
    await VolunteerApplication.create({ eventId: event._id, userId: studentId });
    await expect(VolunteerApplication.create({ eventId: event._id, userId: studentId })).rejects.toMatchObject({ code: 11000 });
  });

  it("concurrent approvals never exceed the event's volunteer capacity", async () => {
    const capacity = 4;
    const event = await createEvent(capacity);
    const applications = await VolunteerApplication.insertMany(
      Array.from({ length: 20 }, () => ({ eventId: event._id, userId: new mongoose.Types.ObjectId() }))
    );

    const results = await Promise.all(applications.map((application) =>
      approveVolunteerApplication({ applicationId: application._id, eventId: event._id, reviewerId: lead._id })
    ));

    const refreshed = await Event.findById(event._id);
    expect(results.filter((result) => result.approved)).toHaveLength(capacity);
    expect(refreshed.approvedApplicationIds).toHaveLength(capacity);
    expect(await VolunteerApplication.countDocuments({ eventId: event._id, status: "approved" })).toBe(capacity);
    expect(await VolunteerApplication.countDocuments({ eventId: event._id, status: "pending" })).toBe(20 - capacity);
  });

  it("reconciliation previews stuck approvals and applies the event claim as truth", async () => {
    const event = await createEvent(1);
    const studentId = new mongoose.Types.ObjectId();
    const stuck = await VolunteerApplication.create({
      eventId: event._id,
      userId: studentId,
      status: "approving",
      approvalClaimedAt: new Date(),
      approvalClaimToken: "claim-test",
    });
    await Event.updateOne({ _id: event._id }, { $addToSet: { approvedApplicationIds: stuck._id } });

    const preview = await reconcileVolunteerApprovals({ log: false, disconnect: false });
    expect(preview.applied).toBe(false);
    expect((await VolunteerApplication.findById(stuck._id)).status).toBe("approving");

    const result = await reconcileVolunteerApprovals({ apply: true, log: false, disconnect: false });
    expect(result.actions[0].nextStatus).toBe("approved");
    expect((await VolunteerApplication.findById(stuck._id)).status).toBe("approved");
  });
});
