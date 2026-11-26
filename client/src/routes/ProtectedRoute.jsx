import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import LoadingScreen from "../components/brand/LoadingScreen.jsx";

export default function ProtectedRoute({ allowedRoles, children }) {
  const { user, loading, isAuthenticated } = useAuth();
  const location = useLocation();

  if (loading) {
    return <LoadingScreen message="Checking authorization..." />;
  }

  if (!isAuthenticated || !user) {
    // Redirect to the appropriate login door
    if (allowedRoles?.includes("admin")) {
      return <Navigate to="/admin/login" replace />;
    }
    if (allowedRoles?.includes("club_lead")) {
      return <Navigate to="/club/login" replace />;
    }
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    // If the authenticated user does not have permission for this route,
    // send them to their role's natural home or root
    if (user.role === "admin") {
      return <Navigate to="/admin" replace />;
    }
    if (user.role === "club_lead") {
      return <Navigate to="/club" replace />;
    }
    return <Navigate to="/" replace />;
  }

  // Student profile completion gate
  if (user.role === "student" && user.profileComplete === false && location.pathname !== "/complete-profile") {
    return <Navigate to="/complete-profile" replace />;
  }

  if (user.role === "student" && user.profileComplete === true && location.pathname === "/complete-profile") {
    return <Navigate to="/student" replace />;
  }

  return children ? children : <Outlet />;
}

