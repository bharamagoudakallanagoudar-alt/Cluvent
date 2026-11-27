import crypto from "crypto";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { OAuth2Client } from "google-auth-library";
import User from "../models/User.js";
import LoginLog from "../models/LoginLog.js";
import AuditLog from "../models/AuditLog.js";
import { getJwtSecret } from "../middleware/auth.js";
import { parseUserAgent } from "../utils/userAgent.js";
import {
  ALLOWED_BRANCHES,
  isValidUsn,
  normalizeUsn,
  validateBranch,
  validateSection,
} from "../constants/academic.js";

// Standard dummy bcrypt hash (60 chars) to prevent timing attacks when user is not found or locked
const DUMMY_HASH = "$2b$10$wO08nF9iHwQG3ZzM0y6eTeP2L1cTj8yC6mY6L2Wc0pY7g7g7g7g7g";

export const LOCKOUT_CONFIG = {
  MAX_FAILED_ATTEMPTS: 5,
  LOCKOUT_DURATION_MS: 15 * 60 * 1000, // 15 minutes
};

/**
 * Returns allowed email domain; fails with clear error if missing from environment.
 * Strips any leading '@' characters.
 */
export const getAllowedEmailDomain = () => {
  const domain = process.env.ALLOWED_EMAIL_DOMAIN;
  if (!domain || !domain.trim()) {
    throw new Error("Configuration error: ALLOWED_EMAIL_DOMAIN environment variable is missing.");
  }
  return domain.replace(/^@+/, "").trim().toLowerCase();
};

/**
 * Sanitizes user document to ensure sensitive fields (e.g. passwordHash, lockout fields) are never returned.
 */
export const sanitizeUser = (user) => {
  const obj = user.toObject ? user.toObject() : { ...user };
  delete obj.passwordHash;
  delete obj.failedLoginCount;
  delete obj.lockedUntil;
  delete obj.__v;

  const isStudent = obj.role === "student";
  const profileComplete = !isStudent || Boolean(
    obj.rollNo &&
      String(obj.rollNo).trim() &&
      obj.branch &&
      String(obj.branch).trim() &&
      obj.year !== null &&
      obj.year !== undefined &&
      obj.section &&
      String(obj.section).trim()
  );

  return {
    id: obj._id ? obj._id.toString() : obj.id,
    name: obj.name,
    email: obj.email,
    role: obj.role,
    accountStatus: obj.accountStatus,
    branch: obj.branch ?? null,
    year: obj.year ?? null,
    rollNo: obj.rollNo ?? null,
    section: obj.section ?? null,
    profileComplete,
    profileVerification: obj.profileVerification || {
      status: "unverified",
      verifiedBy: null,
      verifiedAt: null,
      note: null,
    },
    googleSub: obj.googleSub ?? null,
    clubId: obj.clubId ? obj.clubId.toString() : null,
    skillsEarned: obj.skillsEarned
      ? obj.skillsEarned instanceof Map
        ? Object.fromEntries(obj.skillsEarned)
        : obj.skillsEarned
      : {},
    pointsTotal: obj.pointsTotal ?? 0,
    createdAt: obj.createdAt,
    updatedAt: obj.updatedAt,
  };
};

/**
 * Helper to write a LoginLog entry for admin and club_lead logins.
 * Students and non-existing accounts are strictly ignored.
 */
const recordLoginLog = async ({ user, req, success, failureReason = null, sessionId = null }) => {
  if (!user || (user.role !== "admin" && user.role !== "club_lead")) {
    return;
  }

  try {
    const rawUa = req.headers ? (req.headers["user-agent"] || "") : "";
    const { deviceType, browser, os } = parseUserAgent(rawUa);
    const ip = typeof req.ip === "string" ? req.ip.slice(0, 64) : "";

    await LoginLog.create({
      userId: user._id,
      role: user.role,
      success,
      ip,
      deviceType,
      browser,
      os,
      sessionId: success ? sessionId : null,
      failureReason: success ? null : failureReason,
      loggedInAt: new Date(),
    });
  } catch (err) {
    console.error("[LOGIN LOG ERROR] Failed to record login log:", err.message);
  }
};

/**
 * POST /api/auth/register
 * Whitelists only: name, email, password, role, branch, year, rollNo.
 * Students get accountStatus "active" and immediate token.
 * Club Leads get accountStatus "pending" and no token until admin approval.
 * Public admin creation is forbidden.
 */
export const register = async (req, res, next) => {
  try {
    const { name, email, password, role, branch, year, rollNo } = req.body;

    // NoSQL injection guard: reject non-string email/password before any processing
    if (typeof email !== "string") {
      return res.status(400).json({
        success: false,
        message: "Email must be a string",
      });
    }

    if (typeof password !== "string") {
      return res.status(400).json({
        success: false,
        message: "Password must be a string",
      });
    }

    if (!name || typeof name !== "string" || !name.trim()) {
      return res.status(400).json({
        success: false,
        message: "Name is required",
      });
    }

    if (!email.trim()) {
      return res.status(400).json({
        success: false,
        message: "Email is required",
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        success: false,
        message: "Password must be at least 8 characters long",
      });
    }

    if (password.length > 72) {
      return res.status(400).json({
        success: false,
        message: "Password must not exceed 72 characters",
      });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const allowedDomain = getAllowedEmailDomain();
    const parts = normalizedEmail.split("@");

    if (parts.length !== 2 || parts[1] !== allowedDomain) {
      return res.status(400).json({
        success: false,
        message: `Email domain must be @${allowedDomain}`,
      });
    }

    const [localPart] = parts;
    if (localPart.includes("+")) {
      return res.status(400).json({
        success: false,
        message: "Please use your plain college email without +",
      });
    }

    const userRole = role ? String(role).trim().toLowerCase() : "student";
    if (userRole === "admin") {
      return res.status(400).json({
        success: false,
        message: "Admin accounts cannot be registered publicly",
      });
    }

    if (!["student", "club_lead"].includes(userRole)) {
      return res.status(400).json({
        success: false,
        message: "Invalid role. Only 'student' or 'club_lead' are allowed",
      });
    }

    const allowPasswordSignup =
      (process.env.ALLOW_PASSWORD_SIGNUP ?? "true").trim().toLowerCase() !== "false";
    if (!allowPasswordSignup && userRole === "student") {
      return res.status(403).json({
        success: false,
        message: "Please sign in with Google",
      });
    }

    // Duplicate email check
    const existingUser = await User.findOne({ email: normalizedEmail });
    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "Email is already registered",
      });
    }

    // Role-dependent accountStatus (ignores any client-provided accountStatus)
    const accountStatus = userRole === "club_lead" ? "pending" : "active";

    const passwordHash = await bcrypt.hash(password, 10);

    let user;
    try {
      user = await User.create({
        name: name.trim(),
        email: normalizedEmail,
        passwordHash,
        role: userRole,
        accountStatus,
        branch: branch && typeof branch === "string" ? branch.trim() : null,
        year: year !== undefined && year !== null && !isNaN(Number(year)) ? Number(year) : null,
        rollNo: rollNo && typeof rollNo === "string" ? rollNo.trim() : null,
      });
    } catch (createError) {
      if (createError.code === 11000) {
        return res.status(409).json({
          success: false,
          message: "Email is already registered",
        });
      }
      throw createError;
    }

    const sanitized = sanitizeUser(user);

    if (accountStatus === "active") {
      const secret = getJwtSecret();
      const token = jwt.sign(
        {
          id: user._id.toString(),
          role: user.role,
          clubId: user.clubId ? user.clubId.toString() : null,
        },
        secret,
        { algorithm: "HS256", expiresIn: "7d" }
      );

      return res.status(201).json({
        success: true,
        data: {
          token,
          user: sanitized,
        },
      });
    }

    // Pending club leads do not receive a token
    return res.status(201).json({
      success: true,
      data: {
        user: sanitized,
        message: "Registration successful. Your account is pending admin approval.",
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/auth/login
 * Validates domain, user existence, and password.
 * Uses generic message and constant-time dummy compare for wrong credentials.
 * Rejects non-active accounts (pending, suspended, rejected).
 * Enforces lockout policy and logs telemetry for admin and club_lead accounts.
 */
export const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    // NoSQL injection guard: reject non-string email/password
    if (!email || typeof email !== "string") {
      return res.status(400).json({
        success: false,
        message: "Email and password are required",
      });
    }

    if (!password || typeof password !== "string") {
      return res.status(400).json({
        success: false,
        message: "Email and password are required",
      });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const allowedDomain = getAllowedEmailDomain();
    const parts = normalizedEmail.split("@");

    // Generic error on wrong domain to prevent enumeration
    if (parts.length !== 2 || parts[1] !== allowedDomain) {
      await bcrypt.compare(String(password), DUMMY_HASH);
      return res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
    }

    const user = await User.findOne({ email: normalizedEmail }).select(
      "+passwordHash +failedLoginCount +lockedUntil"
    );

    if (!user || !user.passwordHash) {
      await bcrypt.compare(String(password), DUMMY_HASH);
      return res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
    }

    const now = new Date();

    // Check if account is currently locked
    if (user.lockedUntil && user.lockedUntil > now) {
      await bcrypt.compare(String(password), DUMMY_HASH);

      await recordLoginLog({
        user,
        req,
        success: false,
        failureReason: "locked",
      });

      const retryAfterSec = Math.max(1, Math.ceil((user.lockedUntil.getTime() - now.getTime()) / 1000));
      const remainingMinutes = Math.max(1, Math.ceil(retryAfterSec / 60));

      res.set("Retry-After", String(retryAfterSec));
      return res.status(429).json({
        success: false,
        message: `Too many failed attempts. Try again in ${remainingMinutes} minutes.`,
      });
    }

    // If lock period expired, reset lock state for fresh count
    if (user.lockedUntil && user.lockedUntil <= now) {
      await User.findByIdAndUpdate(user._id, {
        lockedUntil: null,
        failedLoginCount: 0,
      });
      user.lockedUntil = null;
      user.failedLoginCount = 0;
    }

    const isMatch = await bcrypt.compare(String(password), user.passwordHash);

    if (!isMatch) {
      // Atomic increment
      const updatedUser = await User.findByIdAndUpdate(
        user._id,
        { $inc: { failedLoginCount: 1 } },
        { new: true }
      ).select("+failedLoginCount +lockedUntil");

      if (updatedUser && updatedUser.failedLoginCount >= LOCKOUT_CONFIG.MAX_FAILED_ATTEMPTS) {
        const lockUntil = new Date(Date.now() + LOCKOUT_CONFIG.LOCKOUT_DURATION_MS);
        await User.findOneAndUpdate(
          { _id: user._id, failedLoginCount: { $gte: LOCKOUT_CONFIG.MAX_FAILED_ATTEMPTS } },
          { lockedUntil: lockUntil, failedLoginCount: 0 }
        );
      }

      await recordLoginLog({
        user,
        req,
        success: false,
        failureReason: "bad_password",
      });

      return res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
    }

    // Correct password provided: check account status
    if (user.accountStatus !== "active") {
      await recordLoginLog({
        user,
        req,
        success: false,
        failureReason: "account_not_active",
      });

      const message =
        user.accountStatus === "pending"
          ? "Your account is pending admin approval."
          : user.accountStatus === "suspended"
          ? "Your account has been suspended. Please contact administrator."
          : user.accountStatus === "rejected"
          ? `Your account has been rejected${user.rejectionReason ? `: ${user.rejectionReason}` : "."}`
          : "Your account is not active.";

      return res.status(403).json({
        success: false,
        message,
      });
    }

    // Active account: reset failed login count & lockout
    if (user.failedLoginCount > 0 || user.lockedUntil) {
      await User.findByIdAndUpdate(user._id, {
        failedLoginCount: 0,
        lockedUntil: null,
      });
    }

    const sessionId = crypto.randomUUID();

    await recordLoginLog({
      user,
      req,
      success: true,
      sessionId,
      failureReason: null,
    });

    const secret = getJwtSecret();
    const token = jwt.sign(
      {
        id: user._id.toString(),
        role: user.role,
        clubId: user.clubId ? user.clubId.toString() : null,
      },
      secret,
      { algorithm: "HS256", expiresIn: "7d" }
    );

    return res.status(200).json({
      success: true,
      data: {
        token,
        user: sanitizeUser(user),
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/auth/me
 * Returns current authenticated user's profile without passwordHash.
 */
export const getMe = async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    if (user.accountStatus !== "active") {
      return res.status(403).json({
        success: false,
        message: "Account is not active",
      });
    }

    return res.status(200).json({
      success: true,
      data: {
        user: sanitizeUser(user),
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/auth/google
 * Student Google Sign-In with @bmsce.ac.in domain restriction.
 * Verifies ID token with Google OAuth2Client.
 * Links unverified password accounts atomically and invalidates old password.
 */
export const googleLogin = async (req, res, next) => {
  try {
    const clientId = process.env.GOOGLE_CLIENT_ID;
    if (!clientId || !clientId.trim()) {
      return res.status(503).json({
        success: false,
        message: "Google sign-in is not configured",
      });
    }

    const { idToken } = req.body;
    if (!idToken || typeof idToken !== "string") {
      return res.status(400).json({
        success: false,
        message: "idToken is required",
      });
    }

    const client = new OAuth2Client(clientId);
    let ticket;
    try {
      ticket = await client.verifyIdToken({
        idToken,
        audience: clientId,
      });
    } catch {
      return res.status(401).json({
        success: false,
        message: "Invalid Google token",
      });
    }

    const payload = ticket.getPayload();
    if (!payload) {
      return res.status(401).json({
        success: false,
        message: "Invalid Google token payload",
      });
    }

    if (payload.email_verified !== true) {
      return res.status(403).json({
        success: false,
        message: "Google email is not verified",
      });
    }

    const email = typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "";
    if (!email) {
      return res.status(400).json({
        success: false,
        message: "Google token missing email",
      });
    }

    const allowedDomain = getAllowedEmailDomain();
    const lastAtIndex = email.lastIndexOf("@");
    if (lastAtIndex === -1) {
      return res.status(400).json({
        success: false,
        message: "Invalid email format",
      });
    }

    const localPart = email.substring(0, lastAtIndex);
    const domainPart = email.substring(lastAtIndex + 1);

    if (localPart.includes("+")) {
      return res.status(400).json({
        success: false,
        message: "Please use your plain college email without +",
      });
    }

    if (domainPart !== allowedDomain) {
      return res.status(403).json({
        success: false,
        message: `Email domain must be @${allowedDomain}`,
      });
    }

    // hd claim: if present must equal allowed domain; if absent do not fail
    if (payload.hd && payload.hd.toLowerCase() !== allowedDomain) {
      return res.status(403).json({
        success: false,
        message: `Hosted domain must match @${allowedDomain}`,
      });
    }

    const googleSub = payload.sub;
    let user = await User.findOne({ email });

    if (user) {
      // Disallow club leads and admins from using Google Sign-In
      if (user.role === "club_lead" || user.role === "admin") {
        return res.status(403).json({
          success: false,
          message: "This portal is for students only. Please use your official password login.",
        });
      }

      // Check account status
      if (user.accountStatus !== "active") {
        const message =
          user.accountStatus === "pending"
            ? "Your account is pending admin approval."
            : user.accountStatus === "suspended"
            ? "Your account has been suspended. Please contact administrator."
            : user.accountStatus === "rejected"
            ? `Your account has been rejected${user.rejectionReason ? `: ${user.rejectionReason}` : "."}`
            : "Your account is not active.";

        return res.status(403).json({
          success: false,
          message,
        });
      }

      // If student already has googleSub, verify it matches
      if (user.googleSub) {
        if (user.googleSub !== googleSub) {
          return res.status(403).json({
            success: false,
            message: "Google account mismatch",
          });
        }
      } else {
        // Link password student account & invalidate old password hash
        user.googleSub = googleSub;
        user.passwordHash = null;
        await user.save();

        await AuditLog.create({
          actorId: user._id,
          role: user.role,
          action: "LINK_GOOGLE_ACCOUNT",
          targetType: "user",
          targetId: user._id,
          details: {
            email: user.email,
            googleSub,
          },
        });
      }
    } else {
      // Create new active student without password
      user = await User.create({
        name: payload.name ? payload.name.trim() : localPart,
        email,
        role: "student",
        accountStatus: "active",
        googleSub,
        passwordHash: null,
      });
    }

    const secret = getJwtSecret();
    const token = jwt.sign(
      {
        id: user._id.toString(),
        role: user.role,
        clubId: user.clubId ? user.clubId.toString() : null,
      },
      secret,
      { algorithm: "HS256", expiresIn: "7d" }
    );

    return res.status(200).json({
      success: true,
      data: {
        token,
        user: sanitizeUser(user),
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/auth/complete-profile
 * Authenticated student endpoint to complete USN, branch, year, and section.
 */
export const completeProfile = async (req, res, next) => {
  try {
    if (req.user.role !== "student") {
      return res.status(403).json({
        success: false,
        message: "Only students can complete academic profile",
      });
    }

    if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
      return res.status(400).json({
        success: false,
        message: "Invalid request body",
      });
    }

    const { usn, branch, year, section } = req.body;

    if (typeof usn !== "string" || typeof branch !== "string" || typeof section !== "string") {
      return res.status(400).json({
        success: false,
        message: "usn, branch, and section must be strings",
      });
    }

    if (typeof year !== "number" && (typeof year !== "string" || !/^\d+$/.test(String(year).trim()))) {
      return res.status(400).json({
        success: false,
        message: "year must be a number",
      });
    }

    if (!isValidUsn(usn)) {
      return res.status(400).json({
        success: false,
        message: "Invalid USN format. Example: 1BM23CS001",
      });
    }
    const normalizedUsn = normalizeUsn(usn);

    const canonicalBranch = validateBranch(branch);
    if (!canonicalBranch) {
      return res.status(400).json({
        success: false,
        message: `Invalid branch. Allowed: ${ALLOWED_BRANCHES.join(", ")}`,
      });
    }

    const numYear = Number(year);
    if (!Number.isInteger(numYear) || numYear < 1 || numYear > 4) {
      return res.status(400).json({
        success: false,
        message: "Year must be an integer between 1 and 4",
      });
    }

    const canonicalSection = validateSection(section);
    if (!canonicalSection) {
      return res.status(400).json({
        success: false,
        message: "Section must be 1 to 3 alphanumeric characters (e.g. A, B, C)",
      });
    }

    // Case-normalized duplicate USN check
    const existingWithUsn = await User.findOne({
      rollNo: { $regex: new RegExp(`^${normalizedUsn}$`, "i") },
      _id: { $ne: req.user.id },
    });

    if (existingWithUsn) {
      return res.status(409).json({
        success: false,
        message: "USN is already registered to another account",
      });
    }

    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    user.rollNo = normalizedUsn;
    user.branch = canonicalBranch;
    user.year = numYear;
    user.section = canonicalSection;
    await user.save();

    return res.status(200).json({
      success: true,
      data: {
        user: sanitizeUser(user),
      },
      message: "Profile completed successfully",
    });
  } catch (error) {
    next(error);
  }
};
