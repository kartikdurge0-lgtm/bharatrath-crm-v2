import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";

export default function ProtectedRoute() {
  const {
    authLoading,
    profileLoading,
    status,
    isAuthenticated,
    refreshProfile,
  } = useAuth();

  // Authentication or profile is still loading
  if (authLoading || profileLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="text-center">
          <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-gray-200 border-t-blue-600" />
          <p className="mt-3 text-sm text-gray-600">Loading your account...</p>
        </div>
      </div>
    );
  }

  // Profile could not be fetched
  if (status === "PROFILE_ERROR") {
    return (
      <div className="flex min-h-screen items-center justify-center p-4">
        <div className="max-w-md text-center">
          <h2 className="text-lg font-semibold text-gray-800">
            Unable to load your profile
          </h2>
          <p className="mt-2 text-sm text-gray-600">
            Please check your connection and try again.
          </p>
          <button
            onClick={() => void refreshProfile()}
            className="mt-4 rounded-md bg-blue-600 px-5 py-2 text-white hover:bg-blue-700"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  // Profile is missing, inactive, or has an invalid role
  if (status === "PROFILE_INVALID") {
    return (
      <div className="flex min-h-screen items-center justify-center p-4">
        <div className="max-w-md text-center">
          <h2 className="text-lg font-semibold text-gray-800">
            Account access unavailable
          </h2>
          <p className="mt-2 text-sm text-gray-600">
            Your account profile is missing, inactive, or needs administrator
            verification. Please contact your administrator.
          </p>
        </div>
      </div>
    );
  }

  // No authenticated session
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return <Outlet />;
}
