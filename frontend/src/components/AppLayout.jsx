import { useEffect, useMemo, useRef, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/authContext.js";
import { semanticSearch } from "../api/search.js";
import { getVerificationQueue } from "../api/tasks.js";

const INTRO_SESSION_KEY = "teamos_intro_played";
const STATUS_LABELS = {
  todo: "To Do",
  in_progress: "In Progress",
  in_review: "In Review",
  done: "Done",
};

/* Crisp 1.6px monochrome line icons matching the minimalist workspace shell */
const NavIcon = ({ name }) => {
  const props = {
    width: 16,
    height: 16,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.75,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": true,
  };

  switch (name) {
    case "dashboard":
      return (
        <svg {...props}>
          <rect x="3" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="3" width="7" height="7" rx="1.5" />
          <rect x="3" y="14" width="7" height="7" rx="1.5" />
          <rect x="14" y="14" width="7" height="7" rx="1.5" />
        </svg>
      );
    case "projects":
      return (
        <svg {...props}>
          <rect x="3" y="4" width="18" height="16" rx="2" />
          <path d="M9 4v16" />
          <path d="M15 4v16" />
        </svg>
      );
    case "chat":
      return (
        <svg {...props}>
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
        </svg>
      );
    case "approvals":
      return (
        <svg {...props}>
          <path d="M9 11l3 3L22 4" />
          <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
        </svg>
      );
    case "verify":
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="9" />
          <path d="m9 12 2 2 4-4" />
        </svg>
      );
    case "audit":
      return (
        <svg {...props}>
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
        </svg>
      );
    case "team":
      return (
        <svg {...props}>
          <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      );
    case "search":
      return (
        <svg {...props}>
          <circle cx="11" cy="11" r="8" />
          <path d="m21 21-4.3-4.3" />
        </svg>
      );
    case "moon":
      return (
        <svg {...props}>
          <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
        </svg>
      );
    case "logout":
      return (
        <svg {...props}>
          <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
          <polyline points="16 17 21 12 16 7" />
          <line x1="21" y1="12" x2="9" y2="12" />
        </svg>
      );
    case "bell":
      return (
        <svg {...props}>
          <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
      );
    case "sidebar":
      return (
        <svg {...props}>
          <rect x="3" y="3" width="18" height="18" rx="2" />
          <path d="M9 3v18" />
        </svg>
      );
    case "grid":
      return (
        <svg {...props}>
          <circle cx="5" cy="5" r="1" fill="currentColor" />
          <circle cx="12" cy="5" r="1" fill="currentColor" />
          <circle cx="19" cy="5" r="1" fill="currentColor" />
          <circle cx="5" cy="12" r="1" fill="currentColor" />
          <circle cx="12" cy="12" r="1" fill="currentColor" />
          <circle cx="19" cy="12" r="1" fill="currentColor" />
          <circle cx="5" cy="19" r="1" fill="currentColor" />
          <circle cx="12" cy="19" r="1" fill="currentColor" />
          <circle cx="19" cy="19" r="1" fill="currentColor" />
        </svg>
      );
    default:
      return null;
  }
};

export default function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(
    () => localStorage.getItem("teamos_sidebar_collapsed") === "true"
  );
  const [theme] = useState("light");
  const [quickQuery, setQuickQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [taskResults, setTaskResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [showIntro, setShowIntro] = useState(
    () => sessionStorage.getItem(INTRO_SESSION_KEY) !== "1"
  );
  const searchRef = useRef(null);
  const cursorRef = useRef(null);

  useEffect(() => {
    if (
      typeof window === "undefined" ||
      window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ||
      window.matchMedia?.("(pointer: coarse)")?.matches
    ) {
      return undefined;
    }

    const el = cursorRef.current;
    if (!el) return undefined;

    let targetX = -999;
    let targetY = -999;
    let currentX = -999;
    let currentY = -999;
    let visible = false;
    let rafId = 0;

    const tick = () => {
      currentX += (targetX - currentX) * 0.16;
      currentY += (targetY - currentY) * 0.16;
      el.style.transform = `translate3d(${currentX - 190}px, ${currentY - 190}px, 0)`;
      rafId = window.requestAnimationFrame(tick);
    };

    const onPointerMove = (e) => {
      targetX = e.clientX;
      targetY = e.clientY;
      if (!visible) {
        currentX = targetX;
        currentY = targetY;
        el.style.opacity = "1";
        visible = true;
      }
    };

    const onPointerLeave = () => {
      el.style.opacity = "0";
      visible = false;
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    document.addEventListener("mouseleave", onPointerLeave);
    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("mouseleave", onPointerLeave);
      window.cancelAnimationFrame(rafId);
    };
  }, []);

  useEffect(() => {
    const q = quickQuery.trim();
    if (!q || !user.workspace) return;

    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const results = await semanticSearch(q);
        if (!cancelled) {
          setTaskResults(Array.isArray(results) ? results : []);
        }
      } catch {
        if (!cancelled) setTaskResults([]);
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [quickQuery, user.workspace]);

  useEffect(() => {
    if (showIntro) {
      sessionStorage.setItem(INTRO_SESSION_KEY, "1");
    }
  }, [showIntro]);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("teamos_theme", theme);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem("teamos_sidebar_collapsed", String(sidebarCollapsed));
  }, [sidebarCollapsed]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchRef.current?.focus();
        setSearchOpen(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const isStaff = user.role === "admin" || user.role === "reviewer";
  const isAdmin = user.role === "admin";
  const [pendingVerifyCount, setPendingVerifyCount] = useState(0);

  useEffect(() => {
    if (!user.workspace || !isStaff) return undefined;
    let cancelled = false;

    const refreshCount = () => {
      getVerificationQueue()
        .then((list) => {
          if (!cancelled && Array.isArray(list)) {
            setPendingVerifyCount(list.filter((t) => t.status === "in_review").length);
          }
        })
        .catch(() => {});
    };

    refreshCount();
    window.addEventListener("teamos:verification-updated", refreshCount);
    return () => {
      cancelled = true;
      window.removeEventListener("teamos:verification-updated", refreshCount);
    };
  }, [user.workspace, isStaff, location.pathname]);

  const navItems = useMemo(() => {
    const items = [{ to: "/dashboard", label: "Dashboard", icon: "dashboard", end: true }];
    if (user.workspace) {
      items.push({ to: "/projects", label: "Projects & Boards", icon: "projects" });
      items.push({ to: "/chat", label: "Team Chat", icon: "chat", isLive: true });
      if (isStaff) {
        items.push({ to: "/approvals", label: "AI Approvals", icon: "approvals" });
        items.push({
          to: "/verification",
          label: "Verification",
          icon: "verify",
          badge: pendingVerifyCount,
        });
      }
      if (isAdmin) items.push({ to: "/audit", label: "Audit & Security", icon: "audit" });
      items.push({ to: "/team", label: "Team & Apps", icon: "team" });
    }
    return items;
  }, [user.workspace, isStaff, isAdmin, pendingVerifyCount]);

  const filteredNav = useMemo(() => {
    const q = quickQuery.trim().toLowerCase();
    if (!q) return navItems;
    return navItems.filter((item) => item.label.toLowerCase().includes(q));
  }, [navItems, quickQuery]);

  const closeSidebar = () => setSidebarOpen(false);
  const handleLogout = () => {
    sessionStorage.removeItem(INTRO_SESSION_KEY);
    logout();
  };
  const userInitial = (user.name || "U").charAt(0).toUpperCase();

  return (
    <div className="app-shell-pro">
      <div ref={cursorRef} className="fluid-cursor-aura" aria-hidden="true" />
      {showIntro && (
        <div
          className="teamos-intro-curtain"
          aria-hidden="true"
          onAnimationEnd={(e) => {
            if (e.target === e.currentTarget) setShowIntro(false);
          }}
        >
          <div className="teamos-intro-brand">
            <span className="teamos-intro-logo">T</span>
            <span className="teamos-intro-wordmark">TeamOS</span>
          </div>
        </div>
      )}
      {/* Single clean collapsible navigation sidebar (drawer on mobile, collapsible on desktop) */}
      <aside
        className={`nav-sidebar ${sidebarOpen ? "drawer-open" : ""} ${sidebarCollapsed ? "collapsed" : ""}`}
        aria-label="Primary navigation"
      >
        <div className="sidebar-top-row">
          <div className="sidebar-title-wrap">
            <button
              type="button"
              className="sidebar-brand-mark"
              title="TeamOS Dashboard"
              onClick={() => navigate("/dashboard")}
            >
              T
            </button>
            {!sidebarCollapsed && (
              <>
                <span className="brand-name">Team<span>OS</span></span>
                <span className="sidebar-version-pill">v2.4 AI</span>
              </>
            )}
          </div>

          <button
            type="button"
            className="sidebar-collapse-btn"
            aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            onClick={() => setSidebarCollapsed((v) => !v)}
          >
            <NavIcon name="sidebar" />
          </button>

          <button
            type="button"
            className="icon-btn mobile-only-btn"
            aria-label="Close sidebar"
            onClick={closeSidebar}
          >
            ✕
          </button>
        </div>

        {!sidebarCollapsed && (
          <div className="sidebar-section-caption">Workspace Operating System</div>
        )}

        <nav className="sidebar-nav" onClick={closeSidebar}>
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              title={sidebarCollapsed ? item.label : undefined}
              className={({ isActive }) => (isActive ? "active" : "")}
            >
              <span className="nav-icon">
                <NavIcon name={item.icon} />
              </span>
              {!sidebarCollapsed && <span>{item.label}</span>}
              {!sidebarCollapsed && item.isLive && (
                <span className="nav-live-badge">LIVE</span>
              )}
              {!sidebarCollapsed && item.badge > 0 && (
                <span className="nav-count-badge">{item.badge}</span>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-footer">
          {!sidebarCollapsed && user.workspace && (
            <div className="sidebar-workspace-card">
              <div className="sidebar-workspace-left">
                <span className="stitch-pulse-dot" />
                <span className="sidebar-workspace-name">Workspace</span>
                <span className="sidebar-workspace-role">[{user.role}]</span>
              </div>
              <span className="sidebar-latency">14ms</span>
            </div>
          )}

          <button
            type="button"
            className="sidebar-logout-row"
            onClick={handleLogout}
            title={sidebarCollapsed ? "Log out" : undefined}
          >
            <span className="nav-icon">
              <NavIcon name="logout" />
            </span>
            {!sidebarCollapsed && <span>Log out</span>}
          </button>
        </div>
      </aside>

      {sidebarOpen && <div className="drawer-backdrop" onClick={closeSidebar} />}

      {/* Right Workspace Area (Topbar + Page Content) */}
      <div className="main-workspace">
        <header className="slim-topbar">
          <div className="slim-topbar-left">
            <button
              type="button"
              className="icon-btn mobile-only-btn"
              aria-label={sidebarOpen ? "Close sidebar" : "Open sidebar"}
              title={sidebarOpen ? "Close menu" : "Open menu"}
              onClick={() => setSidebarOpen((v) => !v)}
            >
              {sidebarOpen ? "✕" : "☰"}
            </button>

            <div className="topbar-search-wrap">
              <span className="topbar-search-icon">
                <NavIcon name="search" />
              </span>
              <input
                ref={searchRef}
                type="text"
                className="topbar-search-input"
                placeholder="Search tasks, graphs, semantic embeddings..."
                aria-label="Workspace semantic search"
                value={quickQuery}
                onFocus={() => setSearchOpen(true)}
                onBlur={() => setTimeout(() => setSearchOpen(false), 160)}
                onChange={(e) => {
                  const val = e.target.value;
                  setQuickQuery(val);
                  setSearchOpen(true);
                  if (!val.trim() || !user.workspace) {
                    setTaskResults([]);
                    setSearching(false);
                  } else {
                    setSearching(true);
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    setSearchOpen(false);
                    searchRef.current?.blur();
                    return;
                  }
                  if (e.key === "Enter") {
                    const topTask = taskResults[0];
                    if (topTask?.project?._id || topTask?.project) {
                      navigate(`/projects/${topTask.project?._id || topTask.project}`);
                      setQuickQuery("");
                      setTaskResults([]);
                      setSearchOpen(false);
                    } else if (filteredNav.length > 0) {
                      navigate(filteredNav[0].to);
                      setQuickQuery("");
                      setSearchOpen(false);
                    }
                  }
                }}
              />
              <kbd className="topbar-kbd">⌘ K</kbd>

              {searchOpen && quickQuery.trim() && (
                <div className="topbar-search-menu" role="listbox" aria-label="Search results">
                  {user.workspace && (
                    <>
                      <div className="topbar-search-section">Tasks</div>
                      {searching ? (
                        <div className="topbar-search-empty">Searching tasks...</div>
                      ) : taskResults.length === 0 ? (
                        <div className="topbar-search-empty">No matching tasks</div>
                      ) : (
                        taskResults.map((task) => {
                          const projectId = task.project?._id || task.project;
                          const projectName = task.project?.name || "Project";
                          const matchPct = Math.round((task.score || 0) * 100);
                          return (
                            <button
                              key={task._id}
                              type="button"
                              className="topbar-search-task"
                              onMouseDown={() => {
                                if (projectId) navigate(`/projects/${projectId}`);
                                setQuickQuery("");
                                setTaskResults([]);
                                setSearchOpen(false);
                              }}
                            >
                              <div className="topbar-search-task-main">
                                <span className="topbar-search-task-title">{task.title}</span>
                                <span className="topbar-search-task-sub">{projectName}</span>
                              </div>
                              <div className="topbar-search-task-meta">
                                <span className="pill" style={{ fontSize: "0.7rem", padding: "1px 7px" }}>
                                  {STATUS_LABELS[task.status] || task.status}
                                </span>
                                <span className="topbar-match-pill">{matchPct}% match</span>
                              </div>
                            </button>
                          );
                        })
                      )}
                    </>
                  )}

                  {filteredNav.length > 0 && (
                    <>
                      <div className="topbar-search-section">Pages</div>
                      {filteredNav.map((item) => (
                        <button
                          key={item.to}
                          type="button"
                          className="topbar-search-item"
                          onMouseDown={() => {
                            navigate(item.to);
                            setQuickQuery("");
                            setTaskResults([]);
                            setSearchOpen(false);
                          }}
                        >
                          <NavIcon name={item.icon} />
                          <span>{item.label}</span>
                        </button>
                      ))}
                    </>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="slim-topbar-right">
            {user.workspace && isStaff && (
              <span className="topbar-role-chip">Staff View</span>
            )}
            {user.workspace && (
              <div className="topbar-status-chip">
                <span className="stitch-pulse-dot" />
                <span>Gemini 2.5 Flash Connected</span>
              </div>
            )}
            {user.workspace && (
              <button
                type="button"
                className="topbar-icon-circle"
                title="Team Chat"
                aria-label="Open Team Chat"
                onClick={() => navigate("/chat")}
              >
                <NavIcon name="chat" />
              </button>
            )}
            {user.workspace && isStaff && (
              <button
                type="button"
                className="topbar-icon-circle"
                title="Approvals Inbox"
                aria-label="Open Approvals Inbox"
                onClick={() => navigate("/approvals")}
              >
                <NavIcon name="bell" />
                {pendingVerifyCount > 0 && <span className="topbar-notif-dot" />}
              </button>
            )}

            <div className="topbar-user-pill">
              <div className="user-avatar">{userInitial}</div>
              <div className="topbar-user-meta">
                <span className="topbar-user-name">{user.name}</span>
                <span className="topbar-user-role">{user.role}</span>
              </div>
            </div>
          </div>
        </header>

        <main className="content full-content">
          <div key={location.pathname} className="page-transition">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
