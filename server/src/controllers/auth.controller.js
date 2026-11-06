import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import { getJwtSecret } from "../middleware/auth.js";

// Standard dummy bcrypt hash (60 chars) to prevent timing attacks when user is not found
const DUMMY_HASH = "$2b$10$wO08nF9iHwQG3ZzM0y6eTeP2L1cTj8yC6mY6L2Wc0pY7g7g7g7g7g";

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
 * Sanitizes user document to ensure sensitive fields (e.g. passwordHash) are never returned.
 */
export const sanitizeUser = (user) => {
  const obj = user.toObject ? user.toObject() : { ...user };
  delete obj.passwordHash;
  delete obj.__v;

  return {
    id: obj._id ? obj._id.toString() : obj.id,
    name: obj.name,
    email: obj.email,
    role: obj.role,
    accountStatus: obj.accountStatus,
    branch: obj.branch ?? null,
    year: obj.year ?? null,
    rollNo: obj.rollNo ?? null,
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

    const user = await User.findOne({ email: normalizedEmail });
    if (!user) {
      await bcrypt.compare(String(password), DUMMY_HASH);
      return res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
    }

    const isMatch = await bcrypt.compare(String(password), user.passwordHash);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
    }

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

