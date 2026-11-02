/**
 * Temporary auth stub middleware.
 * Shape contract: req.user = { id, role, clubId }
 * Roles: 'student' | 'club_lead' | 'admin'
 *
 * Facilitates development and testing for M2 and M3 before real JWT auth is merged.
 * Supports header overrides (x-user-id, x-user-role, x-club-id) for testing different roles.
 */
export const authStub = (req, res, next) => {
  const role = req.headers["x-user-role"] || "student";
  const id = req.headers["x-user-id"] || "stub-user-id";
  const clubId = req.headers["x-club-id"] || null;

  req.user = {
    id,
    role,
    clubId,
  };

  next();
};

export default authStub;

