/**
 * deployConfig.test.js
 *
 * Tests for hosting-agnostic deployment configuration:
 *   - helmet security headers
 *   - env-driven CORS (allowed / disallowed origin)
 *   - trust proxy from TRUST_PROXY env var
 *   - production error handler hides 5xx details, keeps 4xx messages
 *   - malformed JSON returns 400 with its original message
 *
 * Strategy: rather than re-importing app.js (which is tricky with ESM caching),
 * each test suite builds a minimal Express app using the same configuration
 * logic extracted into small factory functions that mirror what app.js does.
 * This keeps tests fast and avoids ESM module-cache issues with jest.
 */

import express from "express";
import cors from "cors";
import helmet from "helmet";
import request from "supertest";

// ---------------------------------------------------------------------------
// Shared factory helpers — mirrors the logic in app.js
// ---------------------------------------------------------------------------

/** Build the allowed-origins list from a CLIENT_ORIGIN string (or null for dev defaults). */
function buildAllowedOrigins(clientOriginEnv) {
  const DEV_ORIGINS = ["http://localhost:5173", "http://localhost:3000"];
  if (!clientOriginEnv || !clientOriginEnv.trim()) return DEV_ORIGINS;
  return clientOriginEnv
    .split(",")
    .map((o) => o.trim().replace(/\/+$/, ""))
    .filter(Boolean);
}

/** Build a cors() middleware instance with our policy. */
function buildCors(clientOriginEnv) {
  const list = buildAllowedOrigins(clientOriginEnv);
  return cors({
    origin(origin, callback) {
      if (!origin) return callback(null, true); // server-to-server / curl
      if (list.includes(origin)) return callback(null, true);
      return callback(null, false); // disallowed — not an Error → no 500
    },
    credentials: true,
  });
}

/** Build a minimal Express app with helmet + cors + our error handler. */
function buildApp({ clientOriginEnv = "", nodeEnv = "test", trustProxy = undefined } = {}) {
  const app = express();

  // trust proxy
  if (trustProxy !== undefined) {
    const parsed = Number(trustProxy);
    app.set("trust proxy", Number.isNaN(parsed) ? trustProxy : parsed);
  }

  // helmet
  app.use(
    helmet({
      crossOriginOpenerPolicy: { policy: "same-origin-allow-popups" },
      crossOriginResourcePolicy: { policy: "cross-origin" },
      referrerPolicy: { policy: "no-referrer" },
    })
  );

  // cors
  app.use(buildCors(clientOriginEnv));

  // body parser
  app.use(express.json());

  // test routes
  app.get("/api/health", (_req, res) => res.json({ success: true }));
  app.get("/test-500", (_req, _res, next) => {
    const err = new Error("Secret internal details");
    err.status = 500;
    next(err);
  });
  app.get("/test-403", (_req, _res, next) => {
    const err = new Error("Forbidden: insufficient role");
    err.status = 403;
    next(err);
  });
  app.post("/test-json", (req, res) => res.json({ ok: true, body: req.body }));

  // error handler (mirrors app.js)
  app.use((err, req, res, _next) => {
    // Express JSON body-parser emits SyntaxError with status 400
    if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
      return res.status(400).json({ success: false, message: err.message });
    }
    const status = err.status || err.statusCode || 500;
    const isProduction = nodeEnv === "production";
    const isServerError = status >= 500;
    const message =
      isProduction && isServerError
        ? "Internal Server Error"
        : err.message || "Internal Server Error";
    const body = { success: false, message };
    if (!isProduction && err.stack) body.stack = err.stack;
    res.status(status).json(body);
  });

  return app;
}

// ---------------------------------------------------------------------------
// 1. Helmet – security headers must be present on every response
// ---------------------------------------------------------------------------
describe("helmet security headers", () => {
  const app = buildApp();

  it("sets X-Content-Type-Options: nosniff", async () => {
    const res = await request(app).get("/api/health");
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
  });

  it("sets X-Frame-Options", async () => {
    const res = await request(app).get("/api/health");
    expect(res.headers["x-frame-options"]).toBeDefined();
  });

  it("allows Google Sign-In popups while keeping same-origin isolation", async () => {
    const res = await request(app).get("/api/health");
    expect(res.headers["cross-origin-opener-policy"]).toBe("same-origin-allow-popups");
  });

  it("sets explicit Referrer-Policy: no-referrer and helmet security baseline", async () => {
    const res = await request(app).get("/api/health");
    expect(res.headers["referrer-policy"]).toBe("no-referrer");
  });
});

// ---------------------------------------------------------------------------
// 2. CORS – allowed origin receives CORS headers
// ---------------------------------------------------------------------------
describe("CORS – allowed origin", () => {
  const app = buildApp({
    clientOriginEnv: "https://cluvent.vercel.app,https://preview.cluvent.vercel.app",
  });

  it("responds with Access-Control-Allow-Origin for a listed origin", async () => {
    const res = await request(app)
      .get("/api/health")
      .set("Origin", "https://cluvent.vercel.app");
    expect(res.headers["access-control-allow-origin"]).toBe("https://cluvent.vercel.app");
  });

  it("includes Access-Control-Allow-Credentials: true", async () => {
    const res = await request(app)
      .get("/api/health")
      .set("Origin", "https://cluvent.vercel.app");
    expect(res.headers["access-control-allow-credentials"]).toBe("true");
  });

  it("responds with ACAO for the second listed origin", async () => {
    const res = await request(app)
      .get("/api/health")
      .set("Origin", "https://preview.cluvent.vercel.app");
    expect(res.headers["access-control-allow-origin"]).toBe(
      "https://preview.cluvent.vercel.app"
    );
  });

  it("strips trailing slash from origin config (edge case)", async () => {
    const appTrailing = buildApp({
      clientOriginEnv: "https://cluvent.vercel.app/",
    });
    const res = await request(appTrailing)
      .get("/api/health")
      .set("Origin", "https://cluvent.vercel.app");
    expect(res.headers["access-control-allow-origin"]).toBe("https://cluvent.vercel.app");
  });
});

// ---------------------------------------------------------------------------
// 3. CORS – disallowed origin must NOT receive CORS headers and must NOT 500
// ---------------------------------------------------------------------------
describe("CORS – disallowed origin", () => {
  const app = buildApp({
    clientOriginEnv: "https://cluvent.vercel.app",
  });

  it("does not set Access-Control-Allow-Origin for a foreign origin", async () => {
    const res = await request(app)
      .get("/api/health")
      .set("Origin", "https://evil.example.com");
    expect(res.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("returns 2xx/4xx (not 500) so the server stays healthy", async () => {
    const res = await request(app)
      .get("/api/health")
      .set("Origin", "https://evil.example.com");
    // Server still responds; CORS blocking is enforced by the browser.
    expect(res.status).not.toBe(500);
  });
});

// ---------------------------------------------------------------------------
// 4. CORS – dev defaults (CLIENT_ORIGIN unset)
// ---------------------------------------------------------------------------
describe("CORS – dev defaults when CLIENT_ORIGIN is unset", () => {
  const app = buildApp({ clientOriginEnv: "" });

  it("allows localhost:5173 (Vite default port)", async () => {
    const res = await request(app)
      .get("/api/health")
      .set("Origin", "http://localhost:5173");
    expect(res.headers["access-control-allow-origin"]).toBe("http://localhost:5173");
  });

  it("allows localhost:3000", async () => {
    const res = await request(app)
      .get("/api/health")
      .set("Origin", "http://localhost:3000");
    expect(res.headers["access-control-allow-origin"]).toBe("http://localhost:3000");
  });
});

// ---------------------------------------------------------------------------
// 5. trust proxy – set from TRUST_PROXY env var (numeric)
// ---------------------------------------------------------------------------
describe("trust proxy from TRUST_PROXY env", () => {
  it("sets trust proxy to the numeric value from env", () => {
    const app = buildApp({ trustProxy: "1" });
    expect(app.get("trust proxy")).toBe(1);
  });

  it("does NOT set trust proxy when trustProxy is undefined", () => {
    const app = buildApp({ trustProxy: undefined });
    // Express default is false; we do not override it
    expect(app.get("trust proxy")).toBeFalsy();
  });

  it("sets trust proxy to a string value (e.g. loopback)", () => {
    const app = buildApp({ trustProxy: "loopback" });
    expect(app.get("trust proxy")).toBe("loopback");
  });
});

// ---------------------------------------------------------------------------
// 6. Production error handler – 5xx hides details
// ---------------------------------------------------------------------------
describe("production error handler – 5xx", () => {
  const app = buildApp({
    clientOriginEnv: "https://cluvent.vercel.app",
    nodeEnv: "production",
  });

  it("returns 500 with generic message in production", async () => {
    const res = await request(app).get("/test-500");
    expect(res.status).toBe(500);
    expect(res.body.message).toBe("Internal Server Error");
  });

  it("does not leak error details in production 5xx response", async () => {
    const res = await request(app).get("/test-500");
    expect(JSON.stringify(res.body)).not.toContain("Secret internal details");
    expect(res.body.stack).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// 7. Production error handler – 4xx keeps original message and status
// ---------------------------------------------------------------------------
describe("production error handler – 4xx keeps original message", () => {
  const app = buildApp({
    clientOriginEnv: "https://cluvent.vercel.app",
    nodeEnv: "production",
  });

  it("returns 403 with the original message in production", async () => {
    const res = await request(app).get("/test-403");
    expect(res.status).toBe(403);
    expect(res.body.message).toBe("Forbidden: insufficient role");
  });
});

// ---------------------------------------------------------------------------
// 8. Malformed JSON → 400 with its SyntaxError message (not a 500)
// ---------------------------------------------------------------------------
describe("malformed JSON body → 400", () => {
  const app = buildApp({
    clientOriginEnv: "https://cluvent.vercel.app",
    nodeEnv: "production",
  });

  it("returns 400 for malformed JSON in production", async () => {
    const res = await request(app)
      .post("/test-json")
      .set("Content-Type", "application/json")
      .set("Origin", "https://cluvent.vercel.app")
      .send("{bad json}");
    expect(res.status).toBe(400);
  });

  it("includes a non-empty message for malformed JSON (not the generic 5xx message)", async () => {
    const res = await request(app)
      .post("/test-json")
      .set("Content-Type", "application/json")
      .set("Origin", "https://cluvent.vercel.app")
      .send("{bad json}");
    expect(res.body.message).toBeTruthy();
    expect(res.body.message).not.toBe("Internal Server Error");
  });
});
