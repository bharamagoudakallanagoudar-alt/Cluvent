import jwt from "jsonwebtoken";
import User from "../models/User.js";
import { ROLE_PERMISSIONS } from "../constants/permissions.js";

/**
 * Ensures JWT_SECRET is configured; fails with clear error if missing.
 */
export const getJwtSecret = () => {
  const secret = process.env.JWT_SECRET;
  if (!secret || !secret.trim()) {
    throw new Error("Configuration error: JWT_SECRET environment variable is missing.");
  }
  return secret.trim();
};

/**
 * Authentication middleware.
 * Verifies JWT (algorithm pinned to HS256), then loads the user from DB to guarantee:
 * 1. Account status is "active" (blocks suspended/pending users even if holding an old valid token).
 * 2. req.user = { id, role, clubId } is populated strictly from current DB values, not token claims.
 */
export const authenticate = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        success: false,
        message: "Authentication required: missing or invalid Bearer token",
      });
    }

    const token = authHeader.split(" ")[1]?.trim();
    if (!token) {
      return res.status(401).json({
        success: false,
        message: "Authentication required: token missing",
      });
    }

    let decoded;
    try {
      const secret = getJwtSecret();
      decoded = jwt.verify(token, secret, { algorithms: ["HS256"] });
    } catch {
      return res.status(401).json({
        success: false,
        message: "Invalid or expired token",
      });
    }

    // Load user from DB
    const user = await User.findById(decoded.id);
    if (!user) {
      return res.status(401).json({
        success: false,
        message: "User not found",
      });
    }

    // Require accountStatus "active"
    if (user.accountStatus !== "active") {
      const message =
        user.accountStatus === "suspended"
          ? "Account is suspended. Please contact administrator."
          : user.accountStatus === "pending"
          ? "Account is pending admin approval."
          : "Account is not active.";

      return res.status(403).json({
        success: false,
        message,
      });
    }

    // Reject tokens issued prior to password reset (legacy tokens without tv default to 0)
    const tokenVersionClaim = typeof decoded.tv === "number" ? decoded.tv : 0;
    const currentTokenVersion = typeof user.tokenVersion === "number" ? user.tokenVersion : 0;
    if (tokenVersionClaim !== currentTokenVersion) {
      return res.status(401).json({
        success: false,
        message: "Invalid or expired token",
      });
    }

    // Fixed contract: req.user = { id, role, clubId } loaded from current DB values
    req.user = {
      id: user._id.toString(),
      role: user.role,
      clubId: user.clubId ? user.clubId.toString() : null,
    };

    next();
  } catch (error) {
    next(error);
  }
};

/**
 * Role authorization middleware.
 * Usage: requireRole("admin") or requireRole("club_lead", "admin")
 */
export const requireRole = (...roles) => (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      message: "Authentication required",
    });
  }

  if (!roles.includes(req.user.role)) {
    return res.status(403).json({
      success: false,
      message: "Forbidden: insufficient permissions",
    });
  }

  next();
};

/**
 * Permission authorization middleware.
 * Checks whether the authenticated user's role has the required permission.
 */
export const requirePermission = (permission) => (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      message: "Authentication required",
    });
  }

  const { role } = req.user;
  const permissions = ROLE_PERMISSIONS[role] || [];

  if (!permissions.includes(permission)) {
    return res.status(403).json({
      success: false,
      message: "Forbidden: insufficient permissions",
    });
  }

  next();
};

export const authStub = authenticate;
export default authenticate;
