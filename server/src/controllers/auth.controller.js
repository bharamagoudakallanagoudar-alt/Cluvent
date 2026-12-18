import crypto from "crypto";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { OAuth2Client } from "google-auth-library";
import User from "../models/User.js";
import LoginLog from "../models/LoginLog.js";
import AuditLog from "../models/AuditLog.js";
import { getJwtSecret } from "../middleware/auth.js";
import { parseUserAgent } from "../utils/userAgent.js";
import { sendPasswordResetEmail, sendPasswordChangedEmail } from "../services/mailer.service.js";
import { logServerError } from "../utils/logServerError.js";
import { POLICY_VERSION } from "../constants/legalPolicy.js";
import {
  ALLOWED_BRANCHES,
  isValidUsn,
  normalizeUsn,
  validateBranch,
  validateSection,
} from "../constants/academic.js";

// Standard dummy bcrypt hash (60 chars) to prevent timing attacks when user is not found or locked
const DUMMY_HASH = "$2b$10$wO08nF9iHwQG3ZzM0y6eTeP2L1cTj8yC6mY6L2Wc0pY7g7g7g7g7g";
const NEUTRAL_FORGOT_PASSWORD_MESSAGE =
  "If an eligible account with that email exists, a password reset link has been sent.";

const signUserJwt = (user) => {
  const secret = getJwtSecret();
  return jwt.sign(
    {
      id: user._id.toString(),
      role: user.role,
      clubId: user.clubId ? user.clubId.toString() : null,
      tv: typeof user.tokenVersion === "number" ? user.tokenVersion : 0,
    },
    secret,
    { algorithm: "HS256", expiresIn: "7d" }
  );
};

function resolveResetClientUrl() {
  const raw = typeof process.env.CLIENT_URL === "string" ? process.env.CLIENT_URL.trim() : "";
  if (!raw) return null;
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    return null;
  }
  const isProd = process.env.NODE_ENV === "production";
  if (isProd && parsed.protocol !== "https:") {
    return null;
  }
  if (!isProd && parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return null;
  }
  return raw.replace(/\/+$/, "");
}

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
  delete obj.tokenVersion;
  delete obj.passwordResetTokenHash;
  delete obj.passwordResetExpiresAt;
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
    logServerError("auth.recordLoginLog", err);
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
    const { name, email, password, role, branch, year, rollNo, consentAccepted, requestedClubName } = req.body;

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

    let cleanedRequestedClubName = null;
    if (userRole === "club_lead") {
      if (typeof requestedClubName !== "string") {
        return res.status(400).json({ success: false, message: "Club name is required" });
      }
      cleanedRequestedClubName = requestedClubName.trim().normalize("NFKC").replace(/\s+/g, " ");
      if (!cleanedRequestedClubName || cleanedRequestedClubName.length > 100 || /<[^>]*>|[<>]/.test(cleanedRequestedClubName)) {
        return res.status(400).json({ success: false, message: "Club name must be 1–100 characters and cannot contain HTML" });
      }
    }

    if (consentAccepted !== true) {
      return res.status(400).json({
        success: false,
        code: "CONSENT_REQUIRED",
        message: "Please accept the Privacy Policy and Terms before creating an account.",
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
        legalConsentAcceptedAt: new Date(),
        legalConsentPolicyVersion: POLICY_VERSION,
        branch: branch && typeof branch === "string" ? branch.trim() : null,
        year: year !== undefined && year !== null && !isNaN(Number(year)) ? Number(year) : null,
        rollNo: rollNo && typeof rollNo === "string" ? rollNo.trim() : null,
        requestedClubName: cleanedRequestedClubName,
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
      const token = signUserJwt(user);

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

    const token = signUserJwt(user);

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

    const { idToken, expectedDoor = "student", consentAccepted } = req.body;
    if (!["student", "club_lead", "admin"].includes(expectedDoor)) {
      return res.status(400).json({ success: false, message: "Invalid login portal" });
    }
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
      // The requested portal must match the pre-existing account role. Never trust
      // the client to elevate a student or create privileged accounts.
      const roleMatchesPortal =
        user.role === expectedDoor || (expectedDoor === "student" && user.role === "proctor");
      if (!roleMatchesPortal) {
        return res.status(403).json({
          success: false,
          message: "This Google account is not registered for this login portal.",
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
          details: { userId: user._id },
        });
      }
    } else if (expectedDoor === "student") {
      if (consentAccepted !== true) {
        return res.status(409).json({
          success: false,
          code: "CONSENT_REQUIRED",
          message: "Consent required. Accept the Privacy Policy and Terms to create your account.",
        });
      }

      // Create new active student without password
      user = await User.create({
        name: payload.name ? payload.name.trim() : localPart,
        email,
        role: "student",
        accountStatus: "active",
        legalConsentAcceptedAt: new Date(),
        legalConsentPolicyVersion: POLICY_VERSION,
        googleSub,
        passwordHash: null,
      });
    } else {
      return res.status(403).json({
        success: false,
        message: "Privileged accounts must already exist. Use the approved college account for this portal.",
      });
    }

    const token = signUserJwt(user);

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

/**
 * POST /api/auth/forgot-password
 * Always returns the same neutral 200 message with equal-work dummy bcrypt compare.
 * Only active student or club_lead accounts with a passwordHash set receive an email.
 */
export const forgotPassword = async (req, res, next) => {
  try {
    if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
      return res.status(400).json({
        success: false,
        message: "Invalid request body",
      });
    }

    const { email } = req.body;
    if (typeof email !== "string") {
      return res.status(400).json({
        success: false,
        message: "Email must be a string",
      });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const allowedDomain = getAllowedEmailDomain();
    const emailParts = normalizedEmail.split("@");
    const looksLikeDomainEmail =
      emailParts.length === 2 &&
      Boolean(emailParts[0]) &&
      !emailParts[0].includes("+") &&
      emailParts[1] === allowedDomain;

    let candidate = null;
    if (looksLikeDomainEmail) {
      candidate = await User.findOne({ email: normalizedEmail }).select(
        "+passwordHash +passwordResetTokenHash +passwordResetExpiresAt"
      );
    }

    // Constant-time work regardless of account existence or eligibility
    await bcrypt.compare(normalizedEmail || "reset-padding", DUMMY_HASH);

    const isEligible =
      Boolean(candidate) &&
      ["student", "club_lead"].includes(candidate.role) &&
      candidate.accountStatus === "active" &&
      Boolean(candidate.passwordHash);

    if (isEligible) {
      const clientUrl = resolveResetClientUrl();
      if (!clientUrl) {
        if (process.env.NODE_ENV === "production") {
          console.error("[CONFIG ERROR] Valid HTTPS CLIENT_URL is required in production.");
        } else {
          console.warn("[DEV ONLY] CLIENT_URL missing or invalid; reset email not dispatched.");
        }
      } else {
        const rawToken = crypto.randomBytes(32).toString("base64url");
        const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
        const parsedTtl = Number(process.env.PASSWORD_RESET_TTL_MINUTES);
        const ttlMinutes =
          Number.isFinite(parsedTtl) && parsedTtl > 0 ? Math.floor(parsedTtl) : 30;
        const expiresAt = new Date(Date.now() + ttlMinutes * 60 * 1000);

        await User.findByIdAndUpdate(candidate._id, {
          passwordResetTokenHash: tokenHash,
          passwordResetExpiresAt: expiresAt,
        });

        const resetLink = `${clientUrl}/reset-password#token=${rawToken}`;
        await sendPasswordResetEmail({
          to: candidate.email,
          resetLink,
          ttlMinutes,
        });
      }
    }

    return res.status(200).json({
      success: true,
      message: NEUTRAL_FORGOT_PASSWORD_MESSAGE,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/auth/reset-password
 * Validates single-use hashed token (constant-time compare + expiry), enforces registration
 * password policy, clears lockouts, increments tokenVersion to revoke existing JWTs, writes
 * AuditLog (without secrets), and sends best-effort notification.
 */
export const resetPassword = async (req, res, next) => {
  try {
    if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
      return res.status(400).json({
        success: false,
        message: "Invalid request body",
      });
    }

    const { token, password } = req.body;
    const rawToken = typeof token === "string" ? token.trim() : "";

    if (!rawToken) {
      return res.status(400).json({
        success: false,
        message: "Invalid or expired password reset token.",
      });
    }

    const incomingHash = crypto.createHash("sha256").update(rawToken).digest("hex");
    const now = new Date();

    const user = await User.findOne({
      passwordResetTokenHash: incomingHash,
      role: { $in: ["student", "club_lead"] },
      accountStatus: "active",
      passwordHash: { $ne: null },
    }).select("+passwordHash +passwordResetTokenHash +passwordResetExpiresAt +tokenVersion");

    const storedHash =
      typeof user?.passwordResetTokenHash === "string" ? user.passwordResetTokenHash : "";
    const incomingBuf = Buffer.from(incomingHash, "hex");
    const storedBuf = Buffer.from(storedHash, "hex");
    const hashMatches =
      storedBuf.length > 0 &&
      storedBuf.length === incomingBuf.length &&
      crypto.timingSafeEqual(incomingBuf, storedBuf);

    if (
      !user ||
      !hashMatches ||
      !user.passwordResetExpiresAt ||
      user.passwordResetExpiresAt <= now
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid or expired password reset token.",
      });
    }

    if (typeof password !== "string") {
      return res.status(400).json({
        success: false,
        message: "Password must be a string",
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

    const newPasswordHash = await bcrypt.hash(password, 10);

    const updatedUser = await User.findOneAndUpdate(
      {
        _id: user._id,
        passwordResetTokenHash: incomingHash,
        passwordResetExpiresAt: { $gt: now },
        accountStatus: "active",
        role: { $in: ["student", "club_lead"] },
      },
      {
        $set: {
          passwordHash: newPasswordHash,
          passwordResetTokenHash: null,
          passwordResetExpiresAt: null,
          failedLoginCount: 0,
          lockedUntil: null,
        },
        $inc: { tokenVersion: 1 },
      },
      { new: true }
    );

    if (!updatedUser) {
      return res.status(400).json({
        success: false,
        message: "Invalid or expired password reset token.",
      });
    }

    await AuditLog.create({
      actorId: updatedUser._id,
      role: updatedUser.role,
      action: "PASSWORD_RESET",
      targetType: "User",
      targetId: updatedUser._id,
      details: { method: "email_reset" },
    });

    await sendPasswordChangedEmail({ to: updatedUser.email });

    return res.status(200).json({
      success: true,
      message: "Password has been reset successfully. Please sign in with your new password.",
    });
  } catch (error) {
    next(error);
  }
};
