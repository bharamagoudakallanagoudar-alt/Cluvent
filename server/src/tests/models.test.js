import "dotenv/config";
import mongoose from "mongoose";
import {
  User,
  Club,
  Venue,
  Event,
  Registration,
  Certificate,
  PointsLedger,
  LoginLog,
  AuditLog,
  ClubLeadership,
} from "../models/index.js";

describe("T1 Models and Indexes Suite", () => {
  let isDbConnected = false;
  let testUri = null;

  beforeAll(async () => {
    const mainUri = process.env.MONGO_URI;
    if (!mainUri) {
      return;
    }

    // Strictly ensure test database name
    if (process.env.TEST_MONGO_URI) {
      testUri = process.env.TEST_MONGO_URI;
    } else if (mainUri.includes("/cluvent")) {
      testUri = mainUri.replace(/\/cluvent(\?|$)/, "/cluvent_test$1");
    } else {
      testUri = mainUri.replace(/\/?(\?|$)/, "/cluvent_test$1");
    }

    try {
      await mongoose.connect(testUri, { serverSelectionTimeoutMS: 5000 });
      const dbName = mongoose.connection.name;

      // Safety guard: NEVER run on production or main DB
      if (dbName === "cluvent" || !dbName.includes("test")) {
        await mongoose.disconnect();
        throw new Error(`CRITICAL TEST ABORT: Connected to '${dbName}'. Tests must only target cluvent_test!`);
      }

      isDbConnected = true;

      // Ensure indexes for tested models are created in test DB
      await Promise.all([
        Event.init(),
        Registration.init(),
        Certificate.init(),
        PointsLedger.init(),
        LoginLog.init(),
        AuditLog.init(),
      ]);
    } catch (err) {
      console.warn(
        "\n⚠️ Note: MongoDB connection skipped for live queries (Atlas IP whitelist / offline):",
        err.message
      );
    }
  }, 30000);

  afterAll(async () => {
    if (isDbConnected && mongoose.connection.readyState === 1) {
      const dbName = mongoose.connection.name;
      if (dbName.includes("test") && dbName !== "cluvent") {
        await mongoose.connection.dropDatabase();
      }
      await mongoose.disconnect();
    }
  });

  describe("1. Schema & Model Loading", () => {
    it("all 10 models should load and compile without error", () => {
      expect(User).toBeDefined();
      expect(Club).toBeDefined();
      expect(Venue).toBeDefined();
      expect(Event).toBeDefined();
      expect(Registration).toBeDefined();
      expect(Certificate).toBeDefined();
      expect(PointsLedger).toBeDefined();
      expect(LoginLog).toBeDefined();
      expect(AuditLog).toBeDefined();
      expect(ClubLeadership).toBeDefined();
    });
  });

  describe("2. Schema Index Definitions (Mongoose Schemas)", () => {
    it("Event should define { venueId, startTime, endTime } and { venueId, status, startTime, endTime } indexes", () => {
      const indexes = Event.schema.indexes();
      const hasConflictIndex1 = indexes.some(
        ([fields]) => fields.venueId === 1 && fields.startTime === 1 && fields.endTime === 1 && !fields.status
      );
      const hasConflictIndex2 = indexes.some(
        ([fields]) =>
          fields.venueId === 1 &&
          fields.status === 1 &&
          fields.startTime === 1 &&
          fields.endTime === 1
      );

      expect(hasConflictIndex1).toBe(true);
      expect(hasConflictIndex2).toBe(true);
    });

    it("Registration should define unique compound { eventId, userId } index and partial unique { qrToken } index", () => {
      const indexes = Registration.schema.indexes();

      const uniqueCompound = indexes.find(
        ([fields, options]) => fields.eventId === 1 && fields.userId === 1 && options?.unique === true
      );
      expect(uniqueCompound).toBeDefined();

      const partialQrToken = indexes.find(
        ([fields, options]) =>
          fields.qrToken === 1 &&
          options?.unique === true &&
          options?.partialFilterExpression?.qrToken?.$type === "string"
      );
      expect(partialQrToken).toBeDefined();
    });

    it("Certificate should have unique verificationId", () => {
      const path = Certificate.schema.path("verificationId");
      expect(path.options.unique).toBe(true);
    });

    it("PointsLedger should define unique compound { userId, eventId } index", () => {
      const indexes = PointsLedger.schema.indexes();
      const uniqueCompound = indexes.find(
        ([fields, options]) => fields.userId === 1 && fields.eventId === 1 && options?.unique === true
      );
      expect(uniqueCompound).toBeDefined();
    });

    it("LoginLog should define 90-day TTL index on loggedInAt (expireAfterSeconds: 7776000)", () => {
      const indexes = LoginLog.schema.indexes();
      const ttlIndex = indexes.find(
        ([fields, options]) => fields.loggedInAt === 1 && options?.expireAfterSeconds === 7776000
      );
      expect(ttlIndex).toBeDefined();
    });

    it("ClubLeadership should define { clubId, userId } index", () => {
      const indexes = ClubLeadership.schema.indexes();
      const compoundIndex = indexes.find(
        ([fields]) => fields.clubId === 1 && fields.userId === 1
      );
      expect(compoundIndex).toBeDefined();
    });
  });

  describe("3. Event Validators", () => {
    it("should reject an event if endTime is on or before startTime", () => {
      const start = new Date("2026-11-10T10:00:00Z");
      const event = new Event({
        clubId: new mongoose.Types.ObjectId(),
        title: "Invalid Times Event",
        category: "technical",
        venueId: new mongoose.Types.ObjectId(),
        startTime: start,
        endTime: new Date("2026-11-10T09:00:00Z"), // before start
        seatLimit: 100,
        registrationDeadline: new Date("2026-11-10T08:00:00Z"),
        createdBy: new mongoose.Types.ObjectId(),
      });

      const err = event.validateSync();
      expect(err).toBeDefined();
      expect(err.errors.endTime).toBeDefined();
      expect(err.errors.endTime.message).toMatch(/after start time/i);
    });

    it("should reject an event if registrationDeadline is after startTime", () => {
      const start = new Date("2026-11-10T10:00:00Z");
      const event = new Event({
        clubId: new mongoose.Types.ObjectId(),
        title: "Invalid Deadline Event",
        category: "technical",
        venueId: new mongoose.Types.ObjectId(),
        startTime: start,
        endTime: new Date("2026-11-10T12:00:00Z"),
        seatLimit: 100,
        registrationDeadline: new Date("2026-11-10T11:00:00Z"), // after start
        createdBy: new mongoose.Types.ObjectId(),
      });

      const err = event.validateSync();
      expect(err).toBeDefined();
      expect(err.errors.registrationDeadline).toBeDefined();
      expect(err.errors.registrationDeadline.message).toMatch(/(on or before|before or equal)/i);
    });

    it("should pass validation with valid start, end, and deadline dates", () => {
      const start = new Date("2026-11-10T10:00:00Z");
      const event = new Event({
        clubId: new mongoose.Types.ObjectId(),
        title: "Valid Event",
        category: "technical",
        venueId: new mongoose.Types.ObjectId(),
        startTime: start,
        endTime: new Date("2026-11-10T12:00:00Z"),
        seatLimit: 100,
        registrationDeadline: new Date("2026-11-10T09:00:00Z"),
        createdBy: new mongoose.Types.ObjectId(),
      });

      const err = event.validateSync();
      expect(err).toBeUndefined();
    });
  });

  describe("4. AuditLog Append-Only Enforcement", () => {
    it("should reject update and delete operations in pre-hooks", async () => {
      // Query updateOne
      await expect(
        AuditLog.updateOne({ role: "admin" }, { $set: { action: "modified" } })
      ).rejects.toThrow(/AuditLog is append-only/);

      // Query updateMany
      await expect(
        AuditLog.updateMany({ role: "admin" }, { $set: { action: "modified" } })
      ).rejects.toThrow(/AuditLog is append-only/);

      // Query deleteOne
      await expect(AuditLog.deleteOne({ role: "admin" })).rejects.toThrow(/AuditLog is append-only/);

      // Query deleteMany
      await expect(AuditLog.deleteMany({})).rejects.toThrow(/AuditLog is append-only/);

      // Document instance deleteOne
      const log = new AuditLog({
        actorId: new mongoose.Types.ObjectId(),
        role: "admin",
        action: "login",
        targetType: "User",
      });
      await expect(log.deleteOne()).rejects.toThrow(/AuditLog is append-only/);
    });
  });

  describe("5. Live Database Integration (cluvent_test)", () => {
    it("should hide archived events by default in find queries", async () => {
      if (!isDbConnected) {
        console.warn("Skipping live query test: Database not connected.");
        return;
      }

      const dummyClubId = new mongoose.Types.ObjectId();
      const dummyVenueId = new mongoose.Types.ObjectId();
      const dummyUserId = new mongoose.Types.ObjectId();

      await Event.create({
        clubId: dummyClubId,
        title: "Active Tech Workshop",
        category: "technical",
        venueId: dummyVenueId,
        startTime: new Date("2026-11-15T10:00:00Z"),
        endTime: new Date("2026-11-15T12:00:00Z"),
        seatLimit: 50,
        registrationDeadline: new Date("2026-11-15T09:00:00Z"),
        createdBy: dummyUserId,
        archived: false,
      });

      await Event.create({
        clubId: dummyClubId,
        title: "Archived Tech Workshop",
        category: "technical",
        venueId: dummyVenueId,
        startTime: new Date("2026-11-15T14:00:00Z"),
        endTime: new Date("2026-11-15T16:00:00Z"),
        seatLimit: 50,
        registrationDeadline: new Date("2026-11-15T13:00:00Z"),
        createdBy: dummyUserId,
        archived: true,
      });

      // Default query must only return active event
      const defaultResults = await Event.find({ clubId: dummyClubId });
      const titles = defaultResults.map((e) => e.title);
      expect(titles).toContain("Active Tech Workshop");
      expect(titles).not.toContain("Archived Tech Workshop");

      // Query with includeArchived: true option returns both
      const allResults = await Event.find({ clubId: dummyClubId }).setOptions({ includeArchived: true });
      expect(allResults.length).toBeGreaterThanOrEqual(2);
      const allTitles = allResults.map((e) => e.title);
      expect(allTitles).toContain("Active Tech Workshop");
      expect(allTitles).toContain("Archived Tech Workshop");

      // Explicit filter on archived: true should not be overridden
      const explicitArchived = await Event.find({ clubId: dummyClubId, archived: true });
      expect(explicitArchived.length).toBe(1);
      expect(explicitArchived[0].title).toBe("Archived Tech Workshop");

      // Clean up test events
      await Event.deleteMany({ clubId: dummyClubId }).setOptions({ includeArchived: true });
    }, 15000);

    it("should allow saving two registrations with undefined qrToken", async () => {
      if (!isDbConnected) {
        console.warn("Skipping live query test: Database not connected.");
        return;
      }

      const eventId1 = new mongoose.Types.ObjectId();
      const eventId2 = new mongoose.Types.ObjectId();
      const userId1 = new mongoose.Types.ObjectId();
      const userId2 = new mongoose.Types.ObjectId();

      const reg1 = await Registration.create({ eventId: eventId1, userId: userId1 });
      const reg2 = await Registration.create({ eventId: eventId2, userId: userId2 });

      expect(reg1._id).toBeDefined();
      expect(reg2._id).toBeDefined();
      expect(reg1.qrToken).toBeUndefined();
      expect(reg2.qrToken).toBeUndefined();

      await Registration.deleteMany({ _id: { $in: [reg1._id, reg2._id] } });
    });

    it("should reject duplicate qrToken when qrToken string is identical", async () => {
      if (!isDbConnected) {
        console.warn("Skipping live query test: Database not connected.");
        return;
      }

      const eventId = new mongoose.Types.ObjectId();
      const user1 = new mongoose.Types.ObjectId();
      const user2 = new mongoose.Types.ObjectId();
      const sharedQrToken = "TOKEN_XYZ_UNIQUE_123";

      await Registration.create({ eventId, userId: user1, qrToken: sharedQrToken });

      let duplicateError = null;
      try {
        await Registration.create({
          eventId: new mongoose.Types.ObjectId(),
          userId: user2,
          qrToken: sharedQrToken,
        });
      } catch (err) {
        duplicateError = err;
      }

      expect(duplicateError).toBeDefined();
      expect(duplicateError.code).toBe(11000);

      await Registration.deleteMany({ qrToken: sharedQrToken });
    });

    it("should reject duplicate registration for the same event and user", async () => {
      if (!isDbConnected) {
        console.warn("Skipping live query test: Database not connected.");
        return;
      }

      const eventId = new mongoose.Types.ObjectId();
      const userId = new mongoose.Types.ObjectId();

      await Registration.create({ eventId, userId });

      let duplicateError = null;
      try {
        await Registration.create({ eventId, userId });
      } catch (err) {
        duplicateError = err;
      }

      expect(duplicateError).toBeDefined();
      expect(duplicateError.code).toBe(11000);

      await Registration.deleteMany({ eventId, userId });
    });

    it("should have verified TTL index on loggedInAt in live database", async () => {
      if (!isDbConnected) {
        console.warn("Skipping live query test: Database not connected.");
        return;
      }

      const indexes = await LoginLog.collection.indexes();
      const ttlIndex = indexes.find(
        (idx) => idx.key && idx.key.loggedInAt === 1 && idx.expireAfterSeconds !== undefined
      );

      expect(ttlIndex).toBeDefined();
      expect(ttlIndex.expireAfterSeconds).toBe(7776000);
    });
  });
});
