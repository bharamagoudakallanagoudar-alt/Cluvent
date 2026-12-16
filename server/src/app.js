import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import healthRouter from "./routes/health.js";
import authRouter from "./routes/auth.js";
import adminRouter from "./routes/admin.js";
import venueRouter from "./routes/venue.js";
import eventsRouter from "./routes/events.js";
import meRouter from "./routes/me.js";
import attendanceRouter from "./routes/attendance.js";
import verifyRouter from "./routes/verify.js";
import publicRouter from "./routes/public.js";
import activityCategoryRouter from "./routes/activityCategories.js";
import proctorRouter from "./routes/proctor.js";
import clubRouter from "./routes/club.js";
import legalRouter from "./routes/legal.js";

const app = express();

// ---------------------------------------------------------------------------
// trust proxy — driven exclusively by TRUST_PROXY env var (a number or string
// accepted by Express, e.g. "1", "loopback"). Never hard-coded for production.
// If running in production without TRUST_PROXY set, rate-limiters will bucket
// all users under the reverse proxy's IP — log a clear warning.
// ---------------------------------------------------------------------------
if (process.env.TRUST_PROXY) {
  const raw = process.env.TRUST_PROXY;
  const parsed = Number(raw);
  app.set("trust proxy", Number.isNaN(parsed) ? raw : parsed);
} else if (process.env.NODE_ENV === "production") {
  console.warn(
    "[WARN] TRUST_PROXY is not set in production. " +
      "req.ip will reflect the reverse proxy address, not the real client IP. " +
      "Set TRUST_PROXY=1 (or the correct hop count) in your hosting dashboard."
  );
}

// ---------------------------------------------------------------------------
// Security headers — helmet with cross-origin resource policy relaxed so the
// Vercel-hosted client (a different origin) can load assets from this server.
// ---------------------------------------------------------------------------
app.use(
  helmet({
    // Google Identity Services uses a popup for its credential callback.
    // Allow that popup to retain its opener so the GIS flow can complete.
    crossOriginOpenerPolicy: { policy: "same-origin-allow-popups" },
    crossOriginResourcePolicy: { policy: "cross-origin" },
    referrerPolicy: { policy: "no-referrer" },
  })
);

// ---------------------------------------------------------------------------
// CORS — driven by CLIENT_ORIGIN env var (comma-separated list of explicit
// origins, trailing slashes stripped). No wildcard. credentials: true.
// Falls back to localhost defaults in development / test.
// A disallowed origin receives no CORS headers (the browser blocks it);
// we call callback(null, false) instead of throwing an Error so the server
// never returns a 500 for a bad origin.
// ---------------------------------------------------------------------------
const DEV_ORIGINS = ["http://localhost:5173", "http://localhost:3000"];

function buildAllowedOrigins() {
  const raw = process.env.CLIENT_ORIGIN || "";
  if (!raw.trim()) return null; // null → use dev defaults
  return raw
    .split(",")
    .map((o) => o.trim().replace(/\/+$/, "")) // strip trailing slashes
    .filter(Boolean);
}

const allowedOrigins = buildAllowedOrigins();

app.use(
  cors({
    origin(origin, callback) {
      // Allow server-to-server / curl requests (no Origin header)
      if (!origin) return callback(null, true);

      const list = allowedOrigins ?? DEV_ORIGINS;
      if (list.includes(origin)) {
        return callback(null, true);
      }
      // Disallowed: return false (not an Error) — browser blocks, no 500
      return callback(null, false);
    },
    credentials: true,
  })
);

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

if (process.env.NODE_ENV !== "test") {
  app.use(morgan("dev"));
}

// API Routes
app.use("/api", healthRouter);
app.use("/api/auth", authRouter);
app.use("/api/legal", legalRouter);
app.use("/api/admin", adminRouter);
app.use("/api/venues", venueRouter);
app.use("/api/events", eventsRouter);
app.use("/api/me", meRouter);
app.use("/api/attendance", attendanceRouter);
app.use("/api/verify", verifyRouter);
app.use("/api/public", publicRouter);
app.use("/api/activity-categories", activityCategoryRouter);
app.use("/api/proctor", proctorRouter);
app.use("/api/club", clubRouter);

// 404 Handler
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
});

// ---------------------------------------------------------------------------
// Global Error Handler
// 5xx in production: generic message only, no stack trace.
// 4xx (validation, auth, bad JSON, etc.): original message and status kept.
// Development: stack always included for debugging.
// ---------------------------------------------------------------------------
app.use((err, req, res, _next) => {
  // Express's JSON body-parser throws a SyntaxError with status 400 for
  // malformed JSON. Normalise it so it flows through the 4xx path below.
  if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
    return res.status(400).json({ success: false, message: err.message });
  }

  const status = err.status || err.statusCode || 500;
  const isProduction = process.env.NODE_ENV === "production";
  const isServerError = status >= 500;

  const message =
    isProduction && isServerError ? "Internal Server Error" : (err.message || "Internal Server Error");

  const body = { success: false, message };
  if (!isProduction && err.stack) {
    body.stack = err.stack;
  }

  res.status(status).json(body);
});

export default app;
