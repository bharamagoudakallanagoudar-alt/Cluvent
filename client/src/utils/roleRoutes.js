/**
 * Central role → landing/login path mapping.
 * Keeps guards, navbar, and post-login redirects consistent.
 */

const HOME_BY_ROLE = Object.freeze({
  student: "/student",
  proctor: "/proctor",
  club_lead: "/club",
  admin: "/admin",
});

export function getRoleHome(role) {
  return HOME_BY_ROLE[role] || "/";
}

export function getLoginPathForRoles(allowedRoles = []) {
  if (allowedRoles.includes("admin")) return "/admin/login";
  if (allowedRoles.includes("club_lead")) return "/club/login";
  return "/login";
}

export function getPostAuthPath(user, { eventParam = null } = {}) {
  if (!user) return "/login";
  if (user.role === "student" && user.profileComplete === false) {
    return "/complete-profile";
  }
  if (user.role === "student" && eventParam) {
    return `/?event=${encodeURIComponent(eventParam)}`;
  }
  return getRoleHome(user.role);
}
