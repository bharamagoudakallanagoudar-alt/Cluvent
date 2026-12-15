import { afterEach, describe, expect, it, jest } from "@jest/globals";
import mongoose from "mongoose";
import { connectDB } from "../config/db.js";

describe("connectDB startup behavior", () => {
  const originalMongoUri = process.env.MONGO_URI;

  afterEach(() => {
    jest.restoreAllMocks();
    if (originalMongoUri === undefined) delete process.env.MONGO_URI;
    else process.env.MONGO_URI = originalMongoUri;
  });

  it("throws when MONGO_URI is missing without attempting a connection", async () => {
    delete process.env.MONGO_URI;
    const connectSpy = jest.spyOn(mongoose, "connect");

    await expect(connectDB()).rejects.toThrow("MONGO_URI environment variable is required.");
    expect(connectSpy).not.toHaveBeenCalled();
  });

  it("sets a 10 second server selection timeout and propagates connection failures", async () => {
    process.env.MONGO_URI = "mongodb://unit-test.invalid/cluvent";
    const connectionError = new Error("selection timed out");
    const connectSpy = jest.spyOn(mongoose, "connect").mockRejectedValue(connectionError);

    await expect(connectDB()).rejects.toBe(connectionError);
    expect(connectSpy).toHaveBeenCalledWith(process.env.MONGO_URI, { serverSelectionTimeoutMS: 10_000 });
  });
});
