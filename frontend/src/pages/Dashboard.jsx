import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useAuth } from "../context/authContext.js";
import { getErrorMessage } from "../api/client.js";
import { listProjects } from "../api/projects.js";
import { listTasks } from "../api/tasks.js";
import { listApprovals } from "../api/approvals.js";
import { acceptInvite, getMyWorkspace } from "../api/workspaces.js";
import CreateWorkspaceForm from "../components/CreateWorkspaceForm.jsx";
import { EmptyState, SkeletonLoader } from "../components/StateViews.jsx";

const isOverdue = (task) => {
  if (!task.dueDate || task.status === "done") return false;
  return new Date(task.dueDate).getTime() < Date.now();
};

const formatShortDay = (d) => {
  if (!d) return { top: "—", sub: "No date" };
  const dt = new Date(d);
  return {
    top: dt.toLocaleDateString(undefined, { day: "2-digit", month: "short" }),
    sub: String(dt.getFullYear()),
  };
};

const STATUS_LABELS = {
  todo: "To Do",
  in_progress: "In Progress",
  in_review: "In Review",
  done: "Done",
};

export default function Dashboard() {
  const { user, refreshUser } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const isStaff = user.role === "admin" || user.role === "reviewer";
  const isAdmin = user.role === "admin";

  const [workspace, setWorkspace] = useState(null);
  const [members, setMembers] = useState([]);
  const [showStaffModal, setShowStaffModal] = useState(false);
  const [projects, setProjects] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [pendingApprovals, setPendingApprovals] = useState([]);
  const [loading, setLoading] = useState(Boolean(user.workspace));
  const [error, setError] = useState("");
  const [inviteCode, setInviteCode] = useState(() => searchParams.get("invite") || "");
  const [inviteError, setInviteError] = useState("");
  const [joiningInvite, setJoiningInvite] = useState(false);
  const [taskFilter, setTaskFilter] = useState("all"); // "all" | "overdue" | "scheduled"

  const loadDashboard = useCallback(async () => {
    if (!user.workspace) return;
    setLoading(true);
    try {
      const requests = [getMyWorkspace(), listProjects(), listTasks()];
      if (isStaff) requests.push(listApprovals("pending"));
      const [wsData, projList, taskList, approvalsList] = await Promise.all(requests);
      setWorkspace(wsData?.workspace || null);
      setMembers(wsData?.members || []);
      setProjects(projList || []);
      setTasks(taskList || []);
      setPendingApprovals(approvalsList || []);
      setError("");
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [user.workspace, isStaff]);

  useEffect(() => {
    if (!user.workspace) return;
    loadDashboard();
  }, [user.workspace, loadDashboard]);

  // Map of taskId -> true if touched by any pending risk alert
  const riskTaskIds = useMemo(() => {
    const set = new Set();
    for (const a of pendingApprovals) {
      for (const c of a.payload?.changes || []) {
        if (c.taskId) set.add(String(c.taskId));
      }
    }
    return set;
  }, [pendingApprovals]);

  // Overall workspace KPIs
  const kpis = useMemo(() => {
    const total = tasks.length;
    const done = tasks.filter((t) => t.status === "done").length;
    const inReview = tasks.filter((t) => t.status === "in_review").length;
    const overdue = tasks.filter(isOverdue).length;
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;
    return { total, done, inReview, overdue, pct };
  }, [tasks]);

  // Per-project health computation
  const projectHealth = useMemo(() => {
    return projects.map((p) => {
      const pTasks = tasks.filter((t) => String(t.project) === String(p._id));
      const total = pTasks.length;
      const todo = pTasks.filter((t) => t.status === "todo").length;
      const inProgress = pTasks.filter((t) => t.status === "in_progress").length;
      const inReview = pTasks.filter((t) => t.status === "in_review").length;
      const done = pTasks.filter((t) => t.status === "done").length;
      const overdue = pTasks.filter(isOverdue).length;
      const riskHits = pTasks.filter((t) => riskTaskIds.has(String(t._id))).length;
      const pct = total > 0 ? Math.round((done / total) * 100) : 0;

      let health = "healthy";
      let healthLabel = "Healthy";
      if (total > 0 && done === total) {
        health = "completed";
        healthLabel = "Completed";
      } else if (overdue >= 2 || (overdue >= 1 && riskHits > 0)) {
        health = "critical";
        healthLabel = "Critical";
      } else if (overdue >= 1 || riskHits > 0) {
        health = "at_risk";
        healthLabel = "At Risk";
      }

      return {
        ...p,
        total,
        todo,
        inProgress,
        inReview,
        done,
        overdue,
        riskHits,
        pct,
        health,
        healthLabel,
      };
    });
  }, [projects, tasks, riskTaskIds]);

  // Logged-in user's own active tasks
  const myActiveTasks = useMemo(
    () =>
      tasks
        .filter((t) => t.status !== "done" && t.assignee && String(t.assignee._id) === String(user._id))
        .sort((a, b) => {
          if (!a.dueDate) return 1;
          if (!b.dueDate) return -1;
          return new Date(a.dueDate) - new Date(b.dueDate);
        }),
    [tasks, user._id]
  );

  const visibleMyTasks = useMemo(() => {
    if (taskFilter === "overdue") return myActiveTasks.filter(isOverdue);
    if (taskFilter === "scheduled") return myActiveTasks.filter((t) => Boolean(t.dueDate));
    return myActiveTasks;
  }, [myActiveTasks, taskFilter]);

  const staffMembers = useMemo(
    () => members.filter((m) => m.role === "admin" || m.role === "reviewer"),
    [members]
  );

  const onAcceptInvite = async (e) => {
    e.preventDefault();
    if (!inviteCode.trim()) return;
    setInviteError("");
    setJoiningInvite(true);
    try {
      await acceptInvite(inviteCode.trim());
      if (searchParams.has("invite")) {
        searchParams.delete("invite");
        setSearchParams(searchParams, { replace: true });
      }
      await refreshUser();
    } catch (err) {
      setInviteError(getErrorMessage(err));
    } finally {
      setJoiningInvite(false);
    }
  };

  if (!user.workspace) {
    return (
      <>
        <h1>Welcome, {user.name}</h1>
        <p className="muted">{user.email}</p>
        <p>You are not part of a workspace yet. Create one, or join using an invite code from your manager.</p>
        <div className="health-grid">
          <CreateWorkspaceForm />
          <form className="card narrow" onSubmit={onAcceptInvite}>
            <h2>Join with invite code</h2>
            <p className="muted">
              Enter the secret invite code your workspace admin sent to {user.email}.
            </p>
            {inviteError && <div className="error" role="alert">{inviteError}</div>}
            <div className="field">
              <label htmlFor="accept-invite-code">Invite code</label>
              <input
                id="accept-invite-code"
                type="text"
                required
                placeholder="Paste invite code"
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value)}
              />
            </div>
            <button className="btn" type="submit" disabled={joiningInvite}>
              {joiningInvite ? "Joining..." : "Join workspace"}
            </button>
          </form>
        </div>
      </>
    );
  }

  return (
    <>
      {/* Top Header Row */}
      <div className="dash-hero-row">
        <div>
          <div className="stitch-page-head-meta">
            <span className="mono-label mono-label-accent">01 // WORKSPACE TELEMETRY &amp; HEALTH</span>
            <span className="stitch-live-pill">
              <span className="stitch-pulse-dot" />
              {user.role.toUpperCase()} MODE
            </span>
          </div>
          <h1>{workspace ? workspace.name : `Welcome, ${user.name}`}</h1>
          <p className="muted" style={{ marginBottom: 0 }}>
            Live project health, completion progress, and AI risk alerts for {user.name} ({user.role}).
          </p>
        </div>

        <button className="btn btn-ghost" style={{ width: "auto" }} onClick={loadDashboard} disabled={loading}>
          {loading ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      {/* Stitch Connected Hairline KPI Ribbon (zero leftover gap) */}
      <div className={`stitch-kpi-ribbon ${isStaff ? "stitch-kpi-ribbon-5" : "stitch-kpi-ribbon-4"}`}>
        <div className="stitch-kpi-cell">
          <div className="stitch-kpi-top">
            <span className="mono-label">01 // PROJECTS</span>
            <span className="dash-metric-icon" aria-hidden="true">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="3" y="4" width="18" height="16" rx="2" />
                <path d="M9 4v16" />
              </svg>
            </span>
          </div>
          <div>
            <div className="stitch-kpi-val">{projects.length}</div>
            <div className="stitch-kpi-title">Active Workstreams</div>
          </div>
        </div>

        <div className="stitch-kpi-cell">
          <div className="stitch-kpi-top">
            <span className="mono-label">02 // COMPLETION</span>
            <em className="metric-pill metric-pill-green">
              {kpis.done}/{kpis.total}
            </em>
          </div>
          <div>
            <div className="stitch-kpi-val" style={{ color: "var(--accent)" }}>{kpis.pct}%</div>
            <div className="stitch-kpi-title">Overall Progress</div>
          </div>
        </div>

        <div className="stitch-kpi-cell">
          <div className="stitch-kpi-top">
            <span className="mono-label">03 // IN REVIEW</span>
            <span className="dash-metric-icon" aria-hidden="true">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="9" />
                <path d="m9 12 2 2 4-4" />
              </svg>
            </span>
          </div>
          <div>
            <div className="stitch-kpi-val">{kpis.inReview}</div>
            <div className="stitch-kpi-title">Awaiting Sign-off</div>
          </div>
        </div>

        <div className="stitch-kpi-cell">
          <div className="stitch-kpi-top">
            <span className="mono-label">04 // OVERDUE</span>
            {kpis.overdue > 0 && <em className="metric-pill metric-pill-red">Action</em>}
          </div>
          <div>
            <div className={`stitch-kpi-val ${kpis.overdue > 0 ? "text-danger" : ""}`}>
              {kpis.overdue}
            </div>
            <div className="stitch-kpi-title">Schedule Slips</div>
          </div>
        </div>

        {isStaff && (
          <div className="stitch-kpi-cell">
            <div className="stitch-kpi-top">
              <span className="mono-label mono-label-accent">05 // RISK ALERTS</span>
              {pendingApprovals.length > 0 && <em className="metric-pill metric-pill-amber">Pending</em>}
            </div>
            <div>
              <div className={`stitch-kpi-val ${pendingApprovals.length > 0 ? "text-warn" : ""}`}>
                {pendingApprovals.length}
              </div>
              <div className="stitch-kpi-title">AI Proposals</div>
            </div>
          </div>
        )}
      </div>

      {error && (
        <div className="error" role="alert">
          <span>{error}</span>
          <button type="button" className="banner-dismiss-btn" aria-label="Dismiss error" onClick={() => setError("")}>×</button>
        </div>
      )}

      {/* Top 2-Column Workspace Grid: Project Health Tiles (left) + AI Risk Pulse (right) */}
      <div className="dash-grid-main">
        <div className="card">
          <div className="dash-card-head">
            <h2 className="dash-card-title">Project Health</h2>
            <Link to="/projects" className="btn-sm btn-primary-sm dash-header-cta">
              {isAdmin ? "+ New project" : "View all"}
            </Link>
          </div>

          {loading ? (
            <SkeletonLoader variant="cards" />
          ) : projectHealth.length === 0 ? (
            <EmptyState
              message="No projects in this workspace yet."
              action={
                <Link to="/projects" className="btn btn-sm btn-primary-sm">
                  {isAdmin ? "+ Create first project" : "Browse Projects"}
                </Link>
              }
            />
          ) : (
            <div className="channel-grid">
              {projectHealth.map((p) => (
                <Link key={p._id} to={`/projects/${p._id}`} className="channel-tile">
                  <div className="channel-tile-top">
                    <span className="channel-tile-name">{p.name}</span>
                    <span className="status-dot-tag">
                      <span className={`status-dot status-dot-${p.health}`} />
                      {p.healthLabel}
                    </span>
                  </div>

                  <div>
                    <div className="progress-row" style={{ marginBottom: 4 }}>
                      <span className="channel-tile-meta">{p.done}/{p.total} done</span>
                      <span className="channel-tile-meta"><strong>{p.pct}%</strong></span>
                    </div>
                    <div className="progress-track" style={{ marginBottom: 6 }}>
                      <div className={`progress-fill ${p.pct === 100 ? "is-complete" : ""}`} style={{ width: `${p.pct}%` }} />
                    </div>
                    <div className="channel-tile-meta">
                      {p.todo} todo · {p.inProgress} active · {p.inReview} review
                      {p.overdue > 0 ? ` · ${p.overdue} overdue` : ""}
                    </div>
                  </div>
                </Link>
              ))}

              {isAdmin && (
                <Link to="/projects" className="channel-tile channel-tile-dashed">
                  <span>+ Add project</span>
                </Link>
              )}
            </div>
          )}
        </div>

        <div className="card pulse-card">
          <div className="dash-card-head" style={{ marginBottom: 4 }}>
            <h2 className="dash-card-title">Workspace AI Pulse</h2>
            {isStaff ? (
              <button
                type="button"
                className="pill pill-interactive"
                onClick={() => setShowStaffModal(true)}
                title="View workspace staff (Admins & Reviewers)"
              >
                Staff View ({staffMembers.length})
              </button>
            ) : (
              <span className="pill">Member View</span>
            )}
          </div>

          <div>
            <div className="pulse-ring-wrap" aria-label={`Overall workspace completion ${kpis.pct}%`}>
              <svg className="pulse-ring-svg" viewBox="0 0 88 88" aria-hidden="true">
                <circle className="pulse-ring-track" cx="44" cy="44" r="36" />
                <circle
                  className="pulse-ring-fill"
                  cx="44"
                  cy="44"
                  r="36"
                  strokeDasharray="226.195"
                  strokeDashoffset={226.195 * (1 - Math.min(Math.max(kpis.pct, 0), 100) / 100)}
                />
              </svg>
              <span className="pulse-spark-dot" aria-hidden="true" />
              <div className="pulse-ring-center">
                <span className="pulse-ring-pct">{kpis.pct}%</span>
                <span className="pulse-ring-lbl">Done</span>
              </div>
            </div>
            <p className="pulse-subtitle">
              {isStaff && pendingApprovals.length > 0
                ? `${pendingApprovals.length} delay proposal(s) waiting for admin approval.`
                : `Tracking ${kpis.total} task(s) across ${projects.length} project(s).`}
            </p>

            <div className="pulse-chips">
              <Link to="/chat" className="pulse-chip-btn">Open Team Chat</Link>
              {isStaff && (
                <Link to="/approvals" className="pulse-chip-btn">
                  Approvals ({pendingApprovals.length})
                </Link>
              )}
              {isAdmin && (
                <Link to="/audit" className="pulse-chip-btn">Audit Log</Link>
              )}
              <Link to="/team" className="pulse-chip-btn">Team &amp; Roles</Link>
            </div>
          </div>

          <Link
            to={isStaff && pendingApprovals.length > 0 ? "/approvals" : "/projects"}
            className="btn btn-accent"
            style={{ textDecoration: "none" }}
          >
            {isStaff && pendingApprovals.length > 0 ? "Review Risk Alerts" : "Open Projects"}
          </Link>
        </div>
      </div>

      {/* Bottom Grid: Active Risk Alerts (Staff) + My Active Tasks Feed (full-width 2-col grid for Members) */}
      <div className={isStaff ? "dash-grid-bottom" : "dash-grid-bottom dash-grid-bottom-single"}>
        {isStaff && (
          <div className="card">
            <div className="dash-card-head">
              <h2 className="dash-card-title">
                Active Risk Alerts ({pendingApprovals.length})
              </h2>
              <Link to="/approvals" className="pill" style={{ textDecoration: "none" }}>
                Inbox &rarr;
              </Link>
            </div>

            {pendingApprovals.length > 0 ? (
              <div className="feed-list">
                {pendingApprovals.slice(0, 4).map((a) => (
                  <div key={a._id} className="feed-row risk-card">
                    <div className="feed-body">
                      <div className="feed-title">{a.title}</div>
                      {a.summary && <div className="muted-inline" style={{ fontSize: "0.82rem" }}>{a.summary}</div>}
                    </div>
                    <Link to="/approvals" className="btn-sm feed-open-link">Review</Link>
                  </div>
                ))}
              </div>
            ) : (
              <p className="muted" style={{ marginBottom: 0 }}>
                No pending delay proposals right now. Mentioning a task delay in Team Chat or clicking Report Delay on a board creates a proposal here.
              </p>
            )}
          </div>
        )}

        <div className="card">
          <div className="dash-card-head">
            <h2 className="dash-card-title">My Active Tasks ({myActiveTasks.length})</h2>
            <div className="tabs" style={{ marginBottom: 0 }}>
              {[
                { key: "all", label: "All" },
                { key: "overdue", label: "Overdue" },
                { key: "scheduled", label: "Scheduled" },
              ].map((f) => (
                <button
                  key={f.key}
                  type="button"
                  className={`tab ${taskFilter === f.key ? "active" : ""}`}
                  style={{ padding: "4px 10px", fontSize: "0.76rem" }}
                  onClick={() => setTaskFilter(f.key)}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {visibleMyTasks.length === 0 ? (
            <p className="muted" style={{ marginBottom: 0 }}>
              {myActiveTasks.length === 0
                ? "You have no pending tasks assigned right now."
                : "No tasks match this filter."}
            </p>
          ) : (
            <div className={isStaff ? "feed-list" : "feed-list feed-list-grid"}>
              {visibleMyTasks.slice(0, 6).map((t) => {
                const dateMeta = formatShortDay(t.dueDate);
                const overdue = isOverdue(t);
                const statusLabel = STATUS_LABELS[t.status] || t.status.replace("_", " ");
                return (
                  <div key={t._id} className="feed-row">
                    <div className="feed-date-col">
                      <span className={`feed-date-main ${overdue ? "text-danger" : ""}`}>
                        {dateMeta.top}
                      </span>
                      <span className="feed-date-sub">{dateMeta.sub}</span>
                    </div>
                    <div className="feed-body">
                      <div className="feed-title">{t.title}</div>
                      <div className="feed-meta">
                        <span className="pill">{statusLabel}</span>
                        {overdue && <span className="metric-pill metric-pill-red">Overdue</span>}
                      </div>
                    </div>
                    <Link to={`/projects/${t.project}`} className="btn-sm feed-open-link">
                      Open &rarr;
                    </Link>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {showStaffModal && isStaff && (
        <div className="modal-backdrop" onClick={() => setShowStaffModal(false)}>
          <div className="modal card" onClick={(e) => e.stopPropagation()}>
            <div className="dash-card-head" style={{ marginBottom: 8 }}>
              <h2 className="dash-card-title">Workspace Staff ({staffMembers.length})</h2>
              <button
                type="button"
                className="audit-inspect-btn"
                aria-label="Close staff list"
                onClick={() => setShowStaffModal(false)}
              >
                ✕
              </button>
            </div>
            <p className="muted" style={{ marginBottom: 14 }}>
              Admins and Reviewers authorized to create projects, manage tasks, and review work.
            </p>
            {staffMembers.length === 0 ? (
              <p className="muted">No staff members found.</p>
            ) : (
              <div className="feed-list" style={{ marginBottom: 16 }}>
                {staffMembers.map((m) => (
                  <div key={m._id} className="feed-row" style={{ alignItems: "center", justifyContent: "space-between" }}>
                    <div>
                      <div className="feed-title" style={{ marginBottom: 2 }}>{m.name}</div>
                      <div className="muted-inline" style={{ fontSize: "0.8rem" }}>{m.email}</div>
                    </div>
                    <span className={`badge badge-${m.role}`}>{m.role}</span>
                  </div>
                ))}
              </div>
            )}
            <div className="modal-actions">
              <Link
                to="/team"
                className="btn"
                style={{ textDecoration: "none" }}
                onClick={() => setShowStaffModal(false)}
              >
                Manage Team &amp; Roles
              </Link>
              <button type="button" className="btn btn-ghost" onClick={() => setShowStaffModal(false)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
