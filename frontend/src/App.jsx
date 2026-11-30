import { Navigate, Route, Routes } from "react-router-dom";
import ProtectedRoute from "./components/ProtectedRoute.jsx";
import AppLayout from "./components/AppLayout.jsx";
import Login from "./pages/Login.jsx";
import Register from "./pages/Register.jsx";
import Landing from "./pages/Landing.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import Team from "./pages/Team.jsx";
import Projects from "./pages/Projects.jsx";
import ProjectBoard from "./pages/ProjectBoard.jsx";
import Approvals from "./pages/Approvals.jsx";
import AuditLog from "./pages/AuditLog.jsx";
import Chat from "./pages/Chat.jsx";
import WorkVerification from "./pages/WorkVerification.jsx";

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />

      <Route
        element={
          <ProtectedRoute>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/projects" element={<Projects />} />
        <Route path="/projects/:id" element={<ProjectBoard />} />
        <Route path="/chat" element={<Chat />} />
        <Route path="/approvals" element={<Approvals />} />
        <Route path="/verification" element={<WorkVerification />} />
        <Route path="/audit" element={<AuditLog />} />
        <Route path="/team" element={<Team />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
