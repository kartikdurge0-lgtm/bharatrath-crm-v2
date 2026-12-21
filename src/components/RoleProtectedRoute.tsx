import { Navigate, Outlet } from "react-router-dom";
import { useAuth, type CRMRole } from "../contexts/AuthContext";

interface RoleProtectedRouteProps {
  allowedRoles: CRMRole[];
}

export default function RoleProtectedRoute({
  allowedRoles,
}: RoleProtectedRouteProps) {
  const { role, isAuthenticated } = useAuth();

  if (!isAuthenticated || !role) {
    return <Navigate to="/login" replace />;
  }

  if (!allowedRoles.includes(role)) {
    return <Navigate to="/" replace />;
  }

  return <Outlet />;
}
