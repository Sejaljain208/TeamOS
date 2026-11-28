import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useAuth } from "../context/authContext.js";
import { getErrorMessage } from "../api/client.js";
import { listProjects } from "../api/projects.js";
import { listTasks } from "../api/tasks.js";
import { listApprovals } from "../api/approvals.js";
import { acceptInvite, getMyWorkspace } from "../api/workspaces.js";
import CreateWorkspaceForm from "../components/CreateWorkspaceForm.jsx";

const isOverdue = (task) => {
  if (!task.dueDate || task.status === "done") return false;
  return new Date(task.dueDate).getTime() < Date.now();
};

const formatDate = (d) => (d ? new Date(d).toLocaleDateString() : "No due date");

export default function Dashboard() {
  const { user, refreshUser } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const isStaff = user.role === "admin" || user.role === "reviewer";
  const isAdmin = user.role === "admin";

  const [workspace, setWorkspace] = useState(null);
  const [projects, setProjects] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [pendingApprovals, setPendingApprovals] = useState([]);
  const [loading, setLoading] = useState(Boolean(user.workspace));
  const [error, setError] = useState("");
  const [inviteCode, setInviteCode] = useState(() => searchParams.get("invite") || "");
  const [inviteError, setInviteError] = useState("");
  const [joiningInvite, setJoiningInvite] = useState(false);

  const loadDashboard = useCallback(async () => {
    if (!user.workspace) return;
    setLoading(true);
    try {
      const requests = [getMyWorkspace(), listProjects(), listTasks()];
      if (isStaff) requests.push(listApprovals("pending"));
      const [wsData, projList, taskList, approvalsList] = await Promise.all(requests);
      setWorkspace(wsData?.workspace || null);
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
      <div className="board-header">
        <div>
          <h1>{workspace ? `${workspace.name} — Health Dashboard` : `Welcome, ${user.name}`}</h1>
          <p className="muted">
            Live project health, completion progress, and AI risk alerts for {user.name} ({user.role}).
          </p>
        </div>
        <button className="btn btn-ghost" onClick={loadDashboard} disabled={loading}>
          {loading ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      {error && <div className="error" role="alert">{error}</div>}

      {/* Top KPI Summary Strip */}
      <div className="audit-stats">
        <div className="card stat-card">
          <span className="muted-inline">Projects</span>
          <strong>{projects.length}</strong>
        </div>
        <div className="card stat-card">
          <span className="muted-inline">Completion</span>
          <strong>{kpis.pct}%</strong>
          <span className="meta-line">{kpis.done} / {kpis.total} tasks done</span>
        </div>
        <div className="card stat-card">
          <span className="muted-inline">In Review</span>
          <strong>{kpis.inReview}</strong>
        </div>
        <div className="card stat-card">
          <span className="muted-inline">Overdue Tasks</span>
          <strong className={kpis.overdue > 0 ? "text-danger" : ""}>{kpis.overdue}</strong>
        </div>
        {isStaff && (
          <div className="card stat-card">
            <span className="muted-inline">Pending Risk Alerts</span>
            <strong className={pendingApprovals.length > 0 ? "text-warn" : ""}>
              {pendingApprovals.length}
            </strong>
          </div>
        )}
      </div>

      {/* Pending Risk Alerts Banner / Panel (Admin & Reviewer) */}
      {isStaff && pendingApprovals.length > 0 && (
        <div className="card risk-card">
          <div className="risk-header" style={{ marginBottom: 10 }}>
            <div>
              <span className="badge badge-risk-pending">ACTIVE RISK ALERTS ({pendingApprovals.length})</span>
              <h2 style={{ marginTop: 8, marginBottom: 0 }}>AI Proposals Waiting for Approval</h2>
            </div>
            <Link to="/approvals" className="pill">Open Approvals Inbox &rarr;</Link>
          </div>
          <ul className="list" style={{ marginBottom: 0 }}>
            {pendingApprovals.slice(0, 3).map((a) => (
              <li key={a._id}>
                <strong>{a.title}</strong>
                {a.summary && <span className="muted-inline"> — {a.summary}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Project Health Cards */}
      <div className="section-head">
        <h2>Project Health Cards</h2>
        <Link to="/projects" className="muted-inline">Manage all projects &rarr;</Link>
      </div>

      {loading ? (
        <p className="muted">Loading project health...</p>
      ) : projectHealth.length === 0 ? (
        <div className="card">
          <p className="muted" style={{ marginBottom: 0 }}>
            No projects yet. <Link to="/projects">Create your first project</Link> to see health metrics here.
          </p>
        </div>
      ) : (
        <div className="health-grid">
          {projectHealth.map((p) => (
            <Link key={p._id} to={`/projects/${p._id}`} className={`card project-card health-card health-${p.health}`}>
              <div className="health-head">
                <h2 style={{ margin: 0 }}>{p.name}</h2>
                <span className={`badge badge-health-${p.health}`}>{p.healthLabel}</span>
              </div>
              <p className="muted small" style={{ marginTop: 6, marginBottom: 12 }}>
                {p.description || "No description provided."}
              </p>

              <div className="progress-row">
                <span className="muted-inline">Progress</span>
                <strong>{p.pct}% ({p.done}/{p.total})</strong>
              </div>
              <div className="progress-track" aria-label={`Progress ${p.pct}%`}>
                <div className="progress-fill" style={{ width: `${p.pct}%` }} />
              </div>

              <div className="health-pills">
                <span className="pill">To Do: {p.todo}</span>
                <span className="pill">In Progress: {p.inProgress}</span>
                <span className="pill">In Review: {p.inReview}</span>
                <span className="pill">Done: {p.done}</span>
                {p.overdue > 0 && <span className="pill pill-danger">Overdue: {p.overdue}</span>}
                {p.riskHits > 0 && <span className="pill pill-warn">Risk Alert: {p.riskHits}</span>}
              </div>
            </Link>
          ))}
        </div>
      )}

      {/* My Active Tasks */}
      <div className="card" style={{ marginTop: 18 }}>
        <h2>My Active Tasks ({myActiveTasks.length})</h2>
        {myActiveTasks.length === 0 ? (
          <p className="muted" style={{ marginBottom: 0 }}>
            You have no pending tasks assigned right now.
          </p>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Task</th>
                  <th>Status</th>
                  <th>Due Date</th>
                  <th>Board</th>
                </tr>
              </thead>
              <tbody>
                {myActiveTasks.slice(0, 6).map((t) => (
                  <tr key={t._id}>
                    <td><strong>{t.title}</strong></td>
                    <td><span className="pill">{t.status.replace("_", " ")}</span></td>
                    <td className={isOverdue(t) ? "text-danger" : ""}>{formatDate(t.dueDate)}</td>
                    <td><Link to={`/projects/${t.project}`}>Open &rarr;</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Quick Navigation */}
      <div className="quick-links">
        <Link to="/chat" className="pill">Open Team Chat &rarr;</Link>
        {isStaff && <Link to="/approvals" className="pill">Approvals Inbox &rarr;</Link>}
        {isAdmin && <Link to="/audit" className="pill">Audit Log &rarr;</Link>}
        <Link to="/team" className="pill">Team & Roles &rarr;</Link>
      </div>
    </>
  );
}
