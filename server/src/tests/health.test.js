import request from "supertest";
import app from "../app.js";

describe("GET /api/health", () => {
  it("should return 200 OK with success: true and status: 'ok'", async () => {
    const res = await request(app).get("/api/health");

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("success", true);
    expect(res.body).toHaveProperty("data");
    expect(res.body.data).toHaveProperty("status", "ok");
    expect(res.body.data).toHaveProperty("timestamp");
    expect(res.body.data).toHaveProperty("dbStatus");
  });

  it("should return 404 for unknown routes", async () => {
    const res = await request(app).get("/api/unknown-endpoint-xyz");

    expect(res.status).toBe(404);
    expect(res.body).toHaveProperty("success", false);
    expect(res.body).toHaveProperty("message");
  });
});

