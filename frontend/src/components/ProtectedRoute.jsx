import { Navigate } from "react-router-dom";
import { useAuth } from "../context/authContext.js";

// Guard: if the user is not logged in, send them to /login.
// This is the frontend version of the backend "protect" middleware.
export default function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();

  if (loading) return <p className="center-note">Loading...</p>;
  if (!user) return <Navigate to="/login" replace />;
  return children;
}
