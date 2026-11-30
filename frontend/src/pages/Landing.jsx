import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/authContext.js";
import { semanticSearch } from "../api/search.js";

const DAG_NODES = [
  { id: "n1", x: 56, y: 68, w: 46, h: 46, label: "SPEC" },
  { id: "n2", x: 56, y: 158, w: 46, h: 46, label: "AUTH" },
  { id: "n3", x: 56, y: 248, w: 46, h: 46, label: "SYNC" },
  { id: "n4", x: 168, y: 108, w: 50, h: 50, label: "DAG" },
  { id: "n5", x: 168, y: 210, w: 50, h: 50, label: "BFS" },
  { id: "n6", x: 288, y: 74, w: 48, h: 48, label: "RISK" },
  { id: "n7", x: 288, y: 162, w: 54, h: 54, label: "CORE", active: true },
  { id: "n8", x: 288, y: 256, w: 48, h: 48, label: "GATE" },
  { id: "n9", x: 406, y: 118, w: 48, h: 48, label: "AUDIT" },
  { id: "n10", x: 406, y: 214, w: 48, h: 48, label: "SHIP" },
];

const DAG_EDGES = [
  ["n1", "n4"],
  ["n2", "n4"],
  ["n2", "n5"],
  ["n3", "n5"],
  ["n4", "n6"],
  ["n4", "n7"],
  ["n5", "n7"],
  ["n5", "n8"],
  ["n6", "n9"],
  ["n7", "n9"],
  ["n7", "n10"],
  ["n8", "n10"],
];

export default function Landing() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const pageRef = useRef(null);
  const searchRef = useRef(null);

  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const [coords, setCoords] = useState({ x: 0, y: 0, active: false });

  // Interactive grid pointer tracking
  useEffect(() => {
    const el = pageRef.current;
    if (!el) return undefined;

    let rafId = 0;
    let nextX = 0;
    let nextY = 0;

    const onPointerMove = (e) => {
      const rect = el.getBoundingClientRect();
      nextX = Math.round(e.clientX - rect.left);
      nextY = Math.round(e.clientY - rect.top);
      if (!rafId) {
        rafId = window.requestAnimationFrame(() => {
          el.style.setProperty("--grid-mx", `${nextX}px`);
          el.style.setProperty("--grid-my", `${nextY}px`);
          setCoords({ x: nextX, y: nextY, active: true });
          rafId = 0;
        });
      }
    };

    const onPointerLeave = () => {
      setCoords((prev) => ({ ...prev, active: false }));
    };

    el.addEventListener("pointermove", onPointerMove, { passive: true });
    el.addEventListener("pointerleave", onPointerLeave);
    return () => {
      el.removeEventListener("pointermove", onPointerMove);
      el.removeEventListener("pointerleave", onPointerLeave);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  // Cmd/Ctrl+K focuses search bar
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

  // Semantic search when logged in with workspace
  useEffect(() => {
    const q = query.trim();
    if (!q || !user?.workspace) return undefined;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const list = await semanticSearch(q);
        if (!cancelled) setResults(Array.isArray(list) ? list : []);
      } catch {
        if (!cancelled) setResults([]);
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 260);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, user?.workspace]);

  const workspaceTarget = user ? "/dashboard" : "/login";
  const nodeMap = new Map(DAG_NODES.map((n) => [n.id, n]));

  return (
    <div ref={pageRef} className="landing-page">
      {/* Interactive Grid + Pointer Spotlight */}
      <div className="landing-grid-bg" aria-hidden="true" />
      <div className="landing-grid-spotlight" aria-hidden="true" />
      {coords.active && (
        <div
          className="landing-grid-pointer"
          style={{ transform: `translate3d(${coords.x}px, ${coords.y}px, 0)` }}
          aria-hidden="true"
        >
          <span className="landing-pointer-dot" />
          <span className="landing-pointer-coords">
            {coords.x},{coords.y}
          </span>
        </div>
      )}

      {/* Top Header: Brand + Search Bar ONLY + Status + Login + Open Workspace */}
      <header className="landing-topbar">
        <Link to="/" className="landing-brand">
          <span className="brand-name">Team<span>OS</span></span>
          <span className="sidebar-version-pill">V2.4 [AI]</span>
        </Link>

        <div className="landing-search-center">
          <div className="topbar-search-wrap landing-search-wrap">
            <span className="topbar-search-icon" aria-hidden="true">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="11" cy="11" r="8" />
                <path d="m21 21-4.3-4.3" />
              </svg>
            </span>
            <input
              ref={searchRef}
              type="text"
              className="topbar-search-input"
              placeholder={
                user?.workspace
                  ? "Search tasks, graphs, semantic embeddings..."
                  : "Search workspace or press Enter to sign in..."
              }
              aria-label="Search TeamOS"
              value={query}
              onFocus={() => setSearchOpen(true)}
              onBlur={() => setTimeout(() => setSearchOpen(false), 160)}
              onChange={(e) => {
                const val = e.target.value;
                setQuery(val);
                setSearchOpen(true);
                if (!val.trim() || !user?.workspace) {
                  setResults([]);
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
                  const topTask = results[0];
                  if (topTask?.project?._id || topTask?.project) {
                    navigate(`/projects/${topTask.project?._id || topTask.project}`);
                  } else {
                    navigate(workspaceTarget);
                  }
                }
              }}
            />
            <kbd className="topbar-kbd">⌘ K</kbd>

            {searchOpen && query.trim() && (
              <div className="topbar-search-menu" role="listbox" aria-label="Search results">
                {user?.workspace ? (
                  searching ? (
                    <div className="topbar-search-empty">Searching workspace...</div>
                  ) : results.length === 0 ? (
                    <div className="topbar-search-empty">No matching tasks found</div>
                  ) : (
                    results.map((task) => {
                      const projectId = task.project?._id || task.project;
                      return (
                        <button
                          key={task._id}
                          type="button"
                          className="topbar-search-task"
                          onMouseDown={() => {
                            if (projectId) navigate(`/projects/${projectId}`);
                          }}
                        >
                          <div className="topbar-search-task-main">
                            <span className="topbar-search-task-title">{task.title}</span>
                            <span className="topbar-search-task-sub">{task.project?.name || "Project"}</span>
                          </div>
                          <span className="topbar-match-pill">{Math.round((task.score || 0) * 100)}%</span>
                        </button>
                      );
                    })
                  )
                ) : (
                  <button
                    type="button"
                    className="topbar-search-item"
                    onMouseDown={() => navigate("/login")}
                  >
                    <span>Sign in to search workspace tasks &rarr;</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="landing-topbar-actions">
          <span className="stitch-live-pill landing-kernel-pill">
            <span className="stitch-pulse-dot" />
            KERNEL: READY
          </span>

          {user ? (
            <Link to="/dashboard" className="btn btn-ghost landing-login-btn">
              {user.name}
            </Link>
          ) : (
            <Link to="/login" className="btn btn-ghost landing-login-btn">
              Login
            </Link>
          )}

          <Link to={workspaceTarget} className="btn btn-accent landing-cta-btn">
            Open Workspace
          </Link>

          {user && (
            <Link to="/dashboard" className="user-avatar landing-avatar-link" title="Open Workspace">
              {(user.name || "U").charAt(0).toUpperCase()}
            </Link>
          )}
        </div>
      </header>

      {/* Main Floating Hero Section */}
      <main className="landing-hero-shell">
        <div className="landing-hero-grid">
          {/* Left Column: Editorial Headline & Actions */}
          <div className="landing-hero-copy">
            <div className="mono-label mono-label-accent" style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span className="stitch-pulse-dot" />
              <span>REAL INFRASTRUCTURE • INTELLIGENT AGENTS • PROVABLE STATE</span>
            </div>

            <h1 className="landing-headline">
              AI that works inside your <span>engineering pipeline.</span>
            </h1>

            <p className="landing-subcopy">
              Deterministic task graphs, continuous downstream risk surveillance, and calibrated human-in-the-loop approvals across multi-agent workspace pipelines.
            </p>

            <div className="landing-cta-row">
              <Link to={workspaceTarget} className="btn btn-accent landing-hero-primary">
                <span>Open Workspace</span>
                <span aria-hidden="true">&rarr;</span>
              </Link>
              {user ? (
                <Link to="/projects" className="btn btn-ghost landing-hero-secondary">
                  <span>View Projects</span>
                  <span aria-hidden="true">↗</span>
                </Link>
              ) : (
                <Link to="/login" className="btn btn-ghost landing-hero-secondary">
                  <span>Login to Account</span>
                  <span aria-hidden="true">↗</span>
                </Link>
              )}
            </div>

            <div className="landing-sub-bar">
              <span><i className="landing-dot-orange" /> SCALABLE</span>
              <span className="landing-sep">/</span>
              <span><i className="landing-dot-dark" /> DETERMINISTIC</span>
              <span className="landing-sep">/</span>
              <span><i className="landing-dot-orange" /> HUMAN-IN-THE-LOOP</span>
            </div>
          </div>

          {/* Right Column: Floating Topological DAG Visual Card */}
          <div className="landing-visual-card">
            <div className="landing-visual-inner">
              <div className="landing-float-top">
                <div className="stitch-live-pill">
                  <span className="stitch-pulse-dot" />
                  KERNEL_NODE_DAG_09
                </div>
                <div className="landing-float-subpill">
                  TOPOLOGICAL BFS ENGINE: ACTIVE
                </div>
              </div>

              <svg
                viewBox="0 0 510 340"
                className="landing-dag-svg"
                role="img"
                aria-label="Topological dependency DAG visualization"
              >
                <defs>
                  <linearGradient id="dagCubeFace" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#D6CEC2" />
                    <stop offset="100%" stopColor="#B8AFA2" />
                  </linearGradient>
                  <linearGradient id="dagCubeActive" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#FF8A4C" />
                    <stop offset="100%" stopColor="#F9691E" />
                  </linearGradient>
                </defs>

                {/* Fiber-optic orange dependency edges */}
                {DAG_EDGES.map(([fromId, toId]) => {
                  const a = nodeMap.get(fromId);
                  const b = nodeMap.get(toId);
                  if (!a || !b) return null;
                  const x1 = a.x + a.w;
                  const y1 = a.y + a.h / 2;
                  const x2 = b.x;
                  const y2 = b.y + b.h / 2;
                  const mx = (x1 + x2) / 2;
                  return (
                    <g key={`${fromId}-${toId}`}>
                      <path
                        d={`M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`}
                        fill="none"
                        stroke="#F9691E"
                        strokeOpacity="0.45"
                        strokeWidth="1.6"
                      />
                      <circle cx={x1} cy={y1} r="2.5" fill="#F9691E" />
                      <circle cx={x2} cy={y2} r="2.5" fill="#F9691E" />
                    </g>
                  );
                })}

                {/* Isometric Architectural Cube Nodes */}
                {DAG_NODES.map((n) => (
                  <g key={n.id} transform={`translate(${n.x}, ${n.y})`}>
                    <rect
                      x="4"
                      y="5"
                      width={n.w}
                      height={n.h}
                      rx="6"
                      fill="rgba(27, 28, 26, 0.14)"
                    />
                    <rect
                      width={n.w}
                      height={n.h}
                      rx="6"
                      fill={n.active ? "url(#dagCubeActive)" : "url(#dagCubeFace)"}
                      stroke={n.active ? "#A43D00" : "#8D7166"}
                      strokeWidth="1"
                    />
                    <text
                      x={n.w / 2}
                      y={n.h / 2 + 3.5}
                      textAnchor="middle"
                      fill={n.active ? "#FFFFFF" : "#1B1C1A"}
                      fontSize="9.5"
                      fontFamily="JetBrains Mono, monospace"
                      fontWeight="700"
                    >
                      {n.label}
                    </text>
                  </g>
                ))}
              </svg>

              <div className="landing-float-bottom">
                <div className="landing-latency-pill">
                  <span>LATENCY: 14ms</span>
                  <span style={{ opacity: 0.4 }}>•</span>
                  <span>LLAMA-GUARD-3.2</span>
                </div>
                <div className="landing-nodes-pill">
                  104 NODES MONITORED
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
