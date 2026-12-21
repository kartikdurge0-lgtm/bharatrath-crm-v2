import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";

export default function StaffExpenseProtectedRoute() {
  const { role, profile, isAuthenticated } = useAuth();

  // User must be logged in
  if (!isAuthenticated || !role) {
    return <Navigate to="/login" replace />;
  }

  // Administrator and Accounts always have access
  const hasAccess =
    role === "Administrator" ||
    role === "Accounts" ||
    profile?.can_access_staff_expenses === true;

  // Logged-in user without permission
  if (!hasAccess) {
    return <Navigate to="/" replace />;
  }

  return <Outlet />;
}
