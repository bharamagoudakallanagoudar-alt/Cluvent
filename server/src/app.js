import express from "express";
import cors from "cors";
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

const app = express();

const trustProxy = process.env.TRUST_PROXY
  ? (Number(process.env.TRUST_PROXY) || process.env.TRUST_PROXY)
  : (process.env.NODE_ENV === "production" ? 1 : false);

if (trustProxy) {
  app.set("trust proxy", trustProxy);
}

const clientUrl = process.env.CLIENT_URL || "http://localhost:5173";
app.use(
  cors({
    origin: clientUrl,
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
app.use("/api/admin", adminRouter);
app.use("/api/venues", venueRouter);
app.use("/api/events", eventsRouter);
app.use("/api/me", meRouter);
app.use("/api/attendance", attendanceRouter);
app.use("/api/verify", verifyRouter);
app.use("/api/public", publicRouter);
app.use("/api/activity-categories", activityCategoryRouter);

// 404 Handler
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
});

// Global Error Handler
app.use((err, req, res, _next) => {
  const status = err.status || 500;
  const message = err.message || "Internal Server Error";
  res.status(status).json({
    success: false,
    message,
  });
});

export default app;
