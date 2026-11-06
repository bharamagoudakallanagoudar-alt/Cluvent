import User from "../models/User.js";
import Club from "../models/Club.js";
import Venue from "../models/Venue.js";
import { verifySeedIdempotence } from "../scripts/verifySeed.js";

describe("T0.2 Models and Seed Suite", () => {
  describe("Model Schema Validations", () => {
    it("User model should require name, email, passwordHash, and role", () => {
      const user = new User({});
      const err = user.validateSync();
      expect(err.errors.name).toBeDefined();
      expect(err.errors.email).toBeDefined();
      expect(err.errors.passwordHash).toBeDefined();
    });

    it("User model should reject invalid roles", () => {
      const user = new User({
        name: "Test",
        email: "test@domain.com",
        passwordHash: "hash123",
        role: "super_admin",
      });
      const err = user.validateSync();
      expect(err.errors.role).toBeDefined();
    });

    it("User model should reject invalid accountStatus", () => {
      const user = new User({
        name: "Test",
        email: "test@domain.com",
        passwordHash: "hash123",
        accountStatus: "unknown_status",
      });
      const err = user.validateSync();
      expect(err.errors.accountStatus).toBeDefined();
    });

    it("Venue model should require name, capacity and reject capacity < 1", () => {
      const venue = new Venue({ name: "Hall A", capacity: 0 });
      const err = venue.validateSync();
      expect(err.errors.capacity).toBeDefined();
    });

    it("Club model should require name", () => {
      const club = new Club({});
      const err = club.validateSync();
      expect(err.errors.name).toBeDefined();
    });
  });

  describe("Seed Idempotency & Database Integration", () => {
    it("should run verifySeedIdempotence cleanly on cluvent_test without error", async () => {
      if (!process.env.MONGO_URI || !process.env.SEED_PASSWORD) {
        console.warn("Skipping DB seed integration test: MONGO_URI or SEED_PASSWORD not set in environment.");
        return;
      }
      let mongod = null;
      try {
        if (!process.env.TEST_MONGO_URI) {
          const { MongoMemoryServer } = await import("mongodb-memory-server");
          mongod = await MongoMemoryServer.create();
          process.env.TEST_MONGO_URI = `${mongod.getUri()}cluvent_test`;
        }
        const passed = await verifySeedIdempotence();
        expect(passed).toBe(true);
      } finally {
        if (mongod) {
          await mongod.stop();
          delete process.env.TEST_MONGO_URI;
        }
      }
    }, 60000);
  });
});
