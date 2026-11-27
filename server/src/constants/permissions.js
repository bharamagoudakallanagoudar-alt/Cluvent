/**
 * Central role permission mapping for role-based capability checks.
 */
export const ROLE_PERMISSIONS = {
  student: ["view_own_profile", "register_events", "view_own_points"],
  club_lead: ["manage_club_events", "mark_attendance", "post_news"],
  proctor: [
    "view_assigned_students",
    "verify_student_profiles",
    "verify_activity_points",
    "view_proctor_analytics",
  ],
  admin: [
    "manage_venues",
    "manage_clubs",
    "approve_events",
    "manage_proctors",
    "manage_activity_categories",
    "adjust_points",
    "system_audit",
  ],
};

/**
 * Helper to check whether a given role holds a specific permission.
 */
export function hasPermission(role, permission) {
  if (!role || !permission) return false;
  const permissions = ROLE_PERMISSIONS[role];
  return Array.isArray(permissions) && permissions.includes(permission);
}
