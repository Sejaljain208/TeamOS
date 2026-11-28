import { useEffect, useState } from "react";
import { NavLink, Outlet } from "react-router-dom";
import { useAuth } from "../context/authContext.js";

export default function AppLayout() {
  const { user, logout } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [theme, setTheme] = useState(() => localStorage.getItem("teamos_theme") || "dark");

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("teamos_theme", theme);
  }, [theme]);

  const isStaff = user.role === "admin" || user.role === "reviewer";
  const isAdmin = user.role === "admin";

  const closeSidebar = () => setSidebarOpen(false);

  return (
    <div className="app-shell-v2">
      {/* Slim Top Header with Sidebar Toggle Icon + Light/Dark Theme Buttons */}
      <header className="slim-topbar">
        <div className="slim-topbar-left">
          <button
            type="button"
            className="icon-btn"
            aria-label={sidebarOpen ? "Close sidebar" : "Open sidebar"}
            title={sidebarOpen ? "Close menu" : "Open menu"}
            onClick={() => setSidebarOpen((v) => !v)}
          >
            {sidebarOpen ? "✕" : "☰"}
          </button>
          <div className="brand-inline">
            <div className="brand-logo brand-logo-sm">T</div>
            <strong>TeamOS</strong>
          </div>
        </div>

        <div className="slim-topbar-right">
          <div className="theme-switcher" role="group" aria-label="Theme switcher">
            <button
              type="button"
              className={`theme-btn ${theme === "light" ? "active" : ""}`}
              onClick={() => setTheme("light")}
              title="Switch to White Light Theme"
            >
              ☀ Light
            </button>
            <button
              type="button"
              className={`theme-btn ${theme === "dark" ? "active" : ""}`}
              onClick={() => setTheme("dark")}
              title="Switch to Blue Dark Theme"
            >
              ☾ Dark
            </button>
          </div>
          <span className="muted-inline">{user.name}</span>
          <span className={`badge badge-${user.role}`}>{user.role}</span>
          <button className="btn btn-ghost" onClick={logout}>
            Log out
          </button>
        </div>
      </header>

      {/* Overlay Drawer Sidebar (shows only when toggled) */}
      <aside className={`drawer-sidebar ${sidebarOpen ? "drawer-open" : ""}`}>
        <div className="sidebar-brand">
          <div className="brand-logo">T</div>
          <div>
            <div className="brand-name">TeamOS</div>
            <div className="brand-sub">AI Workspace</div>
          </div>
          <button
            type="button"
            className="icon-btn"
            style={{ marginLeft: "auto" }}
            aria-label="Close sidebar"
            onClick={closeSidebar}
          >
            ✕
          </button>
        </div>

        <nav className="sidebar-nav" onClick={closeSidebar}>
          <NavLink to="/" end>
            <span className="nav-icon">◈</span> Dashboard
          </NavLink>
          {user.workspace && (
            <NavLink to="/projects">
              <span className="nav-icon">▦</span> Projects
            </NavLink>
          )}
          {user.workspace && (
            <NavLink to="/chat">
              <span className="nav-icon">💬</span> Team Chat
            </NavLink>
          )}
          {user.workspace && isStaff && (
            <NavLink to="/approvals">
              <span className="nav-icon">⚡</span> Approvals
            </NavLink>
          )}
          {user.workspace && isAdmin && (
            <NavLink to="/audit">
              <span className="nav-icon">🛡</span> Audit Log
            </NavLink>
          )}
          {user.workspace && (
            <NavLink to="/team">
              <span className="nav-icon">👥</span> Team
            </NavLink>
          )}
        </nav>

        <div className="sidebar-footer">
          <div className="user-chip">
            <div className="user-avatar">{(user.name || "U").charAt(0).toUpperCase()}</div>
            <div className="user-info">
              <div className="user-name">{user.name}</div>
              <span className={`badge badge-${user.role}`}>{user.role}</span>
            </div>
          </div>
          <button className="btn btn-ghost logout-btn" onClick={logout}>
            Log out
          </button>
        </div>
      </aside>

      {sidebarOpen && <div className="drawer-backdrop" onClick={closeSidebar} />}

      <main className="content full-content">
        <Outlet />
      </main>
    </div>
  );
}
