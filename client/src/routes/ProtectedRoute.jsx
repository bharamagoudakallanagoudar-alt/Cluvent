import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import LoadingScreen from "../components/brand/LoadingScreen.jsx";
import { getLoginPathForRoles, getRoleHome } from "../utils/roleRoutes.js";

export default function ProtectedRoute({ allowedRoles, children }) {
  const { user, loading, isAuthenticated } = useAuth();
  const location = useLocation();

  if (loading) {
    return <LoadingScreen message="Checking authorization..." />;
  }

  if (!isAuthenticated || !user) {
    return <Navigate to={getLoginPathForRoles(allowedRoles)} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to={getRoleHome(user.role)} replace />;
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

