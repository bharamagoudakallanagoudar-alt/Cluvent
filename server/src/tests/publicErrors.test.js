import { afterAll, afterEach, beforeAll, describe, expect, it, jest } from "@jest/globals";
import express from "express";
import mongoose from "mongoose";
import request from "supertest";
import { MongoMemoryServer } from "mongodb-memory-server";
import Event from "../models/Event.js";
import Club from "../models/Club.js";
import {
  getPublicCalendar,
  getPublicClubs,
  getPublicEvents,
  getPublicStats,
  getCurrentIstMonthInfo,
} from "../controllers/public.controller.js";

describe("public controller internal error logging", () => {
  let mongoServer;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(`${mongoServer.getUri()}cluvent_public_error_test`);
  }, 60_000);

  afterAll(async () => {
    await mongoose.disconnect();
    await mongoServer.stop();
  }, 30_000);

  afterEach(() => jest.restoreAllMocks());

  function makeApp() {
    const testApp = express();
    testApp.get("/events", getPublicEvents);
    testApp.get("/calendar", getPublicCalendar);
    testApp.get("/stats", getPublicStats);
    testApp.get("/clubs", getPublicClubs);
    return testApp;
  }

  async function expectLoggedGenericError(response, operation, logSpy) {
    expect(response.status).toBe(500);
    expect(response.body).toEqual({ success: false, message: "Internal Server Error" });
    expect(logSpy).toHaveBeenCalledTimes(1);
    const logged = logSpy.mock.calls[0][0];
    expect(Object.keys(logged).sort()).toEqual(["message", "operation", "stack"]);
    expect(logged.operation).toBe(operation);
    expect(logged.message).toContain("database failed");
    expect(logged.stack).toContain("Error:");
    expect(JSON.stringify(logged)).not.toContain("secret");
    expect(JSON.stringify(response.body)).not.toContain("database failed");
  }

  it("logs getPublicEvents failures without exposing error details to clients", async () => {
    const logSpy = jest.spyOn(console, "error").mockImplementation(() => {});
    jest.spyOn(Event, "countDocuments").mockReturnValue({
      collation: () => Promise.reject(
        new Error(
          "database failed mongodb://user:secret@db.invalid/cluvent; user=member@bmsce.ac.in; Authorization: Bearer abc123; accessToken=opaque-value"
        )
      ),
    });

    const response = await request(makeApp()).get("/events");
    await expectLoggedGenericError(response, "public.getPublicEvents", logSpy);
    const logged = logSpy.mock.calls[0][0];
    expect(JSON.stringify(logged)).not.toContain("member@bmsce.ac.in");
    expect(JSON.stringify(logged)).not.toContain("abc123");
    expect(JSON.stringify(logged)).not.toContain("opaque-value");
  });

  it("logs getPublicCalendar failures without exposing error details to clients", async () => {
    const logSpy = jest.spyOn(console, "error").mockImplementation(() => {});
    const query = {
      select() { return this; },
      populate() { return this; },
      sort() { return this; },
      limit() { return this; },
      lean: () => Promise.reject(new Error("database failed in calendar query")),
    };
    jest.spyOn(Event, "find").mockReturnValue(query);
    const { monthStr } = getCurrentIstMonthInfo();

    const response = await request(makeApp()).get(`/calendar?month=${monthStr}`);
    await expectLoggedGenericError(response, "public.getPublicCalendar", logSpy);
  });

  it("logs getPublicStats failures without exposing error details to clients", async () => {
    const logSpy = jest.spyOn(console, "error").mockImplementation(() => {});
    jest.spyOn(Event, "countDocuments").mockRejectedValue(new Error("database failed in stats query"));

    const response = await request(makeApp()).get("/stats");
    await expectLoggedGenericError(response, "public.getPublicStats", logSpy);
  });

  it("logs getPublicClubs failures without exposing error details to clients", async () => {
    const logSpy = jest.spyOn(console, "error").mockImplementation(() => {});
    const query = {
      collation() { return this; },
      select() { return this; },
      sort() { return this; },
      limit() { return this; },
      lean: () => Promise.reject(new Error("database failed in clubs query")),
    };
    jest.spyOn(Club, "find").mockReturnValue(query);

    const response = await request(makeApp()).get("/clubs");
    await expectLoggedGenericError(response, "public.getPublicClubs", logSpy);
  });
});
