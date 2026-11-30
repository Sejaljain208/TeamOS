import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { useAuth } from "../context/authContext.js";
import { getErrorMessage } from "../api/client.js";
import { getVerificationQueue, reviewTask } from "../api/tasks.js";
import { getMyWorkspace } from "../api/workspaces.js";
import { getConnectedPlatformBadges } from "../utils/platformLinks.js";
import { EmptyState, SkeletonLoader } from "../components/StateViews.jsx";

const STATUS_LABELS = {
  todo: "To Do",
  in_progress: "In Progress",
  in_review: "In Review",
  done: "Done",
};

const formatDate = (d) =>
  d ? new Date(d).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : "—";

const safeProofUrl = (raw) => {
  const clean = String(raw || "").trim();
  if (!clean || /^javascript:/i.test(clean)) return null;
  return /^https?:\/\//i.test(clean) ? clean : `https://${clean}`;
};

export default function WorkVerification() {
  const { user } = useAuth();
  const isStaff = user.role === "admin" || user.role === "reviewer";

  const [tab, setTab] = useState("pending"); // "pending" | "members"
  const [tasks, setTasks] = useState([]);
  const [members, setMembers] = useState([]);
  const [selectedMemberId, setSelectedMemberId] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busyId, setBusyId] = useState(null);
  const [changeTarget, setChangeTarget] = useState(null); // taskId currently typing feedback for
  const [feedbackMap, setFeedbackMap] = useState({});

  const loadQueue = useCallback(async () => {
    try {
      const [queueData, wsData] = await Promise.all([getVerificationQueue(), getMyWorkspace()]);
      setTasks(queueData || []);
      setMembers(wsData?.members || []);
      setError("");
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!user.workspace || !isStaff) return;
    let cancelled = false;
    Promise.all([getVerificationQueue(), getMyWorkspace()])
      .then(([queueData, wsData]) => {
        if (!cancelled) {
          setTasks(queueData || []);
          setMembers(wsData?.members || []);
          setError("");
        }
      })
      .catch((err) => {
        if (!cancelled) setError(getErrorMessage(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user.workspace, isStaff]);

  const pendingTasks = useMemo(
    () => tasks.filter((t) => t.status === "in_review"),
    [tasks]
  );

  const memberTasks = useMemo(() => {
    if (selectedMemberId === "all") return tasks;
    return tasks.filter((t) => t.assignee && String(t.assignee._id) === String(selectedMemberId));
  }, [tasks, selectedMemberId]);

  const selectedMember = useMemo(
    () => members.find((m) => String(m._id) === String(selectedMemberId)) || null,
    [members, selectedMemberId]
  );

  const memberSummary = useMemo(() => {
    let done = 0;
    let inReview = 0;
    let inProgress = 0;
    for (const t of memberTasks) {
      if (t.status === "done") done += 1;
      else if (t.status === "in_review") inReview += 1;
      else if (t.status === "in_progress") inProgress += 1;
    }
    return { done, inReview, inProgress, total: memberTasks.length };
  }, [memberTasks]);

  const handleApprove = async (task) => {
    setError("");
    setNotice("");
    setBusyId(task._id);
    try {
      await reviewTask(task._id, "approve", "Verified in Work Verification");
      setNotice(`Verified "${task.title}" — marked Done.`);
      await loadQueue();
      window.dispatchEvent(new Event("teamos:verification-updated"));
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const handleRequestChanges = async (task) => {
    const comment = (feedbackMap[task._id] || "").trim();
    if (!comment) {
      setError("Write a short note explaining what needs to change.");
      return;
    }
    setError("");
    setNotice("");
    setBusyId(task._id);
    try {
      await reviewTask(task._id, "changes", comment);
      setChangeTarget(null);
      setFeedbackMap((prev) => ({ ...prev, [task._id]: "" }));
      setNotice(`Requested changes on "${task.title}" — moved back to In Progress.`);
      await loadQueue();
      window.dispatchEvent(new Event("teamos:verification-updated"));
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  if (!user.workspace || !isStaff) return <Navigate to="/dashboard" replace />;

  return (
    <>
      <div className="stitch-page-head">
        <div>
          <div className="stitch-page-head-meta">
            <span className="mono-label mono-label-accent">04 // QUALITY &amp; PROOF VERIFICATION</span>
            <span className="stitch-live-pill">
              <span className="stitch-pulse-dot" />
              {pendingTasks.length} IN QUEUE
            </span>
          </div>
          <h1>Work Verification</h1>
          <p className="stitch-page-head-sub">
            Verify submitted tasks across all projects, inspect acceptance criteria &amp; coding profiles, or audit work by teammate.
          </p>
        </div>
        <button type="button" className="btn btn-ghost" style={{ width: "auto" }} onClick={loadQueue} disabled={loading}>
          {loading ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      <div className="tabs">
        <button
          type="button"
          className={`tab ${tab === "pending" ? "active" : ""}`}
          onClick={() => setTab("pending")}
        >
          Pending Verification ({pendingTasks.length})
        </button>
        <button
          type="button"
          className={`tab ${tab === "members" ? "active" : ""}`}
          onClick={() => setTab("members")}
        >
          By Member ({members.length})
        </button>
      </div>

      {notice && <div className="success" role="status">{notice}</div>}
      {error && <div className="error" role="alert">{error}</div>}

      {loading ? (
        <SkeletonLoader variant="cards" />
      ) : tab === "pending" ? (
        pendingTasks.length === 0 ? (
          <div className="card">
            <EmptyState message="All caught up — no tasks pending verification right now." />
          </div>
        ) : (
          <div className="verify-list">
            {pendingTasks.map((task) => {
              const criteria = task.acceptanceCriteria || [];
              const doneCriteria = criteria.filter((c) => c.checked).length;
              const prUrl = safeProofUrl(task.githubPr);
              const assigneeBadges = getConnectedPlatformBadges(task.assignee?.connectedApps);
              const canVerify =
                user.role === "admin" || String(task.assignee?._id) !== String(user._id);

              return (
                <div key={task._id} className="card verify-card">
                  <div className="verify-card-top">
                    <div>
                      <div className="verify-meta-pills">
                        <span className="pill">{task.project?.name || "Project"}</span>
                        <span className="badge badge-risk-pending">In Review</span>
                        <span className="muted-inline" style={{ fontSize: "0.78rem" }}>
                          Updated {formatDate(task.updatedAt)}
                        </span>
                      </div>
                      <h2 style={{ marginTop: 8, marginBottom: 4 }}>{task.title}</h2>
                      {task.description && (
                        <p className="muted" style={{ marginBottom: 8 }}>{task.description}</p>
                      )}
                    </div>

                    <div className="verify-assignee-box">
                      <span className="muted-inline" style={{ fontSize: "0.76rem" }}>Submitted by</span>
                      <strong>{task.assignee?.name || "Unassigned"}</strong>
                      {assigneeBadges.length > 0 && (
                        <div className="platform-badge-row" style={{ marginTop: 4, justifyContent: "flex-end" }}>
                          {assigneeBadges.map((b) => (
                            <a
                              key={b.key}
                              href={b.href}
                              target="_blank"
                              rel="noreferrer"
                              className={`platform-badge platform-${b.key}`}
                            >
                              {b.label} ↗
                            </a>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="verify-details-row">
                    <div className="verify-criteria-summary">
                      <span className="muted-inline" style={{ fontWeight: 600 }}>
                        Acceptance Criteria: {doneCriteria}/{criteria.length} checked
                      </span>
                      {criteria.length > 0 && (
                        <div className="verify-criteria-chips">
                          {criteria.map((c, idx) => (
                            <span key={idx} className={`pill ${c.checked ? "verify-chip-done" : ""}`}>
                              {c.checked ? "✓ " : "○ "}
                              {c.text}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    {prUrl && (
                      <a href={prUrl} target="_blank" rel="noreferrer" className="btn-sm">
                        View Proof / PR ↗
                      </a>
                    )}
                    {task.project?._id && (
                      <Link to={`/projects/${task.project._id}`} className="btn-sm" style={{ textDecoration: "none" }}>
                        Open Board &rarr;
                      </Link>
                    )}
                  </div>

                  {canVerify ? (
                    <div className="verify-actions-row">
                      {changeTarget === task._id ? (
                        <div className="risk-actions" style={{ width: "100%" }}>
                          <input
                            type="text"
                            placeholder="Explain what needs to change..."
                            value={feedbackMap[task._id] || ""}
                            onChange={(e) =>
                              setFeedbackMap((prev) => ({ ...prev, [task._id]: e.target.value }))
                            }
                          />
                          <button
                            type="button"
                            className="btn btn-danger"
                            style={{ width: "auto" }}
                            disabled={busyId === task._id}
                            onClick={() => handleRequestChanges(task)}
                          >
                            {busyId === task._id ? "Sending..." : "Submit Changes"}
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost"
                            style={{ width: "auto" }}
                            disabled={busyId === task._id}
                            onClick={() => setChangeTarget(null)}
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <>
                          <button
                            type="button"
                            className="btn btn-success"
                            style={{ width: "auto" }}
                            disabled={busyId === task._id}
                            onClick={() => handleApprove(task)}
                          >
                            {busyId === task._id ? "Verifying..." : "Verify & Mark Done"}
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger"
                            style={{ width: "auto" }}
                            disabled={busyId === task._id}
                            onClick={() => setChangeTarget(task._id)}
                          >
                            Request Changes
                          </button>
                        </>
                      )}
                    </div>
                  ) : (
                    <p className="muted small" style={{ marginBottom: 0 }}>
                      Only another Admin can verify your own submitted task.
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )
      ) : (
        <>
          <div className="card">
            <div className="audit-toolbar-pro" style={{ padding: 0, borderBottom: 0 }}>
              <div className="verify-member-pills">
                <button
                  type="button"
                  className={`tab ${selectedMemberId === "all" ? "active" : ""}`}
                  onClick={() => setSelectedMemberId("all")}
                >
                  All Members ({tasks.length})
                </button>
                {members.map((m) => (
                  <button
                    key={m._id}
                    type="button"
                    className={`tab ${selectedMemberId === m._id ? "active" : ""}`}
                    onClick={() => setSelectedMemberId(m._id)}
                  >
                    {m.name}
                  </button>
                ))}
              </div>
            </div>

            {selectedMember && (
              <div className="verify-member-banner">
                <div>
                  <strong>{selectedMember.name}</strong>{" "}
                  <span className={`badge badge-${selectedMember.role}`}>{selectedMember.role}</span>
                  <div className="muted-inline" style={{ fontSize: "0.82rem", marginTop: 2 }}>
                    {selectedMember.email}
                  </div>
                </div>
                <div className="platform-badge-row">
                  {getConnectedPlatformBadges(selectedMember.connectedApps).length === 0 ? (
                    <span className="muted-inline" style={{ fontSize: "0.82rem" }}>
                      No coding profiles linked yet
                    </span>
                  ) : (
                    getConnectedPlatformBadges(selectedMember.connectedApps).map((b) => (
                      <a
                        key={b.key}
                        href={b.href}
                        target="_blank"
                        rel="noreferrer"
                        className={`platform-badge platform-${b.key}`}
                      >
                        {b.label} ↗
                      </a>
                    ))
                  )}
                </div>
              </div>
            )}

            <div className="dash-metrics dash-metrics-4" style={{ marginTop: 14, marginBottom: 0 }}>
              <div className="dash-metric">
                <span className="dash-metric-lbl">Total Tasks</span>
                <span className="dash-metric-val">{memberSummary.total}</span>
              </div>
              <div className="dash-metric">
                <span className="dash-metric-lbl">Verified (Done)</span>
                <span className="dash-metric-val">{memberSummary.done}</span>
              </div>
              <div className="dash-metric">
                <span className="dash-metric-lbl">In Review</span>
                <span className="dash-metric-val">{memberSummary.inReview}</span>
              </div>
              <div className="dash-metric">
                <span className="dash-metric-lbl">In Progress</span>
                <span className="dash-metric-val">{memberSummary.inProgress}</span>
              </div>
            </div>
          </div>

          <div className="card audit-table-card">
            {memberTasks.length === 0 ? (
              <p className="muted" style={{ padding: "22px 18px", margin: 0 }}>
                No tasks assigned to this member yet.
              </p>
            ) : (
              <div className="table-wrap">
                <table className="table verify-table-pro">
                  <thead>
                    <tr>
                      <th>Task</th>
                      <th>Project</th>
                      <th>Member</th>
                      <th>Status</th>
                      <th>Criteria</th>
                      <th style={{ textAlign: "right" }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {memberTasks.map((t) => {
                      const criteria = t.acceptanceCriteria || [];
                      const doneCriteria = criteria.filter((c) => c.checked).length;
                      const badges = getConnectedPlatformBadges(t.assignee?.connectedApps);
                      const canVerify =
                        t.status === "in_review" &&
                        (user.role === "admin" || String(t.assignee?._id) !== String(user._id));

                      return (
                        <tr key={t._id}>
                          <td>
                            <div className="audit-msg-title">{t.title}</div>
                            {t.reviewComment && (
                              <div className="audit-msg-sub">Note: {t.reviewComment}</div>
                            )}
                          </td>
                          <td>
                            {t.project?._id ? (
                              <Link to={`/projects/${t.project._id}`} className="verify-project-tag">
                                {t.project.name}
                              </Link>
                            ) : (
                              "—"
                            )}
                          </td>
                          <td>
                            <div><strong>{t.assignee?.name || "Unassigned"}</strong></div>
                            {badges.length > 0 && (
                              <div className="platform-badge-row" style={{ marginTop: 4 }}>
                                {badges.slice(0, 3).map((b) => (
                                  <a
                                    key={b.key}
                                    href={b.href}
                                    target="_blank"
                                    rel="noreferrer"
                                    className={`platform-badge platform-${b.key}`}
                                  >
                                    {b.label} ↗
                                  </a>
                                ))}
                              </div>
                            )}
                          </td>
                          <td>
                            <span className="pill">{STATUS_LABELS[t.status] || t.status}</span>
                          </td>
                          <td className="nowrap muted-inline">
                            {doneCriteria}/{criteria.length}
                          </td>
                          <td style={{ textAlign: "right" }}>
                            {canVerify ? (
                              <button
                                type="button"
                                className="btn-sm btn-primary-sm verify-action-btn"
                                disabled={busyId === t._id}
                                onClick={() => handleApprove(t)}
                              >
                                {busyId === t._id ? "..." : "Verify & Done"}
                              </button>
                            ) : t.project?._id ? (
                              <Link to={`/projects/${t.project._id}`} className="btn-sm verify-action-btn">
                                Open &rarr;
                              </Link>
                            ) : null}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </>
  );
}
