import AuditLog from "../models/AuditLog.js";
import { sanitizeAuditDetails } from "../utils/auditSanitizer.js";
import { logServerError } from "../utils/logServerError.js";

/**
 * Reusable audit middleware that intercepts res.json on 2xx responses.
 * Never fails the client request; logs any database creation errors safely.
 *
 * @param {string} action - Action identifier, e.g. "APPROVE_CLUB_LEAD"
 * @param {string} targetType - Target resource type, e.g. "User", "Event"
 * @param {Function} [getTargetId] - Function(req, res, data) returning target ID
 * @param {Function} [getDetails] - Function(req, res, data) returning raw details object
 * @param {Object} [options] - Options configuring audit triggers
 * @param {number} [options.onlyStatusCode] - Only audit when res.statusCode matches (e.g. 201)
 */
export function audit(action, targetType, getTargetId, getDetails, options = {}) {
  return function auditMiddleware(req, res, next) {
    const originalJson = res.json.bind(res);

    res.json = async function auditedJson(data) {
      // Restore original res.json right away to prevent multiple wrapping
      res.json = originalJson;

      const statusCode = res.statusCode || 200;
      const isSuccess = statusCode >= 200 && statusCode < 300;
      const matchesStatusCode = !options.onlyStatusCode || statusCode === options.onlyStatusCode;

      if (isSuccess && matchesStatusCode && req.user) {
        try {
          const rawTargetId = typeof getTargetId === "function"
            ? getTargetId(req, res, data)
            : (req.params?.id || null);

          const rawDetails = typeof getDetails === "function"
            ? getDetails(req, res, data)
            : {};

          const sanitizedDetails = sanitizeAuditDetails(rawDetails) || {};

          await AuditLog.create({
            actorId: req.user.id || req.user._id,
            role: req.user.role,
            action,
            targetType,
            targetId: rawTargetId || null,
            details: sanitizedDetails,
          });
        } catch (err) {
          logServerError("audit.record", err);
        }
      }

      return originalJson(data);
    };

    next();
  };
}

