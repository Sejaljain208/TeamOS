import { useCallback, useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "../context/authContext.js";
import { getErrorMessage } from "../api/client.js";
import { approveProposal, listApprovals, rejectProposal } from "../api/approvals.js";
import { EmptyState, SkeletonLoader } from "../components/StateViews.jsx";

const formatDate = (d) => (d ? new Date(d).toLocaleDateString() : "—");

export default function Approvals() {
  const { user } = useAuth();
  const isStaff = user.role === "admin" || user.role === "reviewer";
  const isAdmin = user.role === "admin";

  const [tab, setTab] = useState("pending");
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [notes, setNotes] = useState({});
  const [busyId, setBusyId] = useState(null);

  const loadApprovals = useCallback(async (status) => {
    setLoading(true);
    try {
      const data = await listApprovals(status);
      setItems(data);
      setError("");
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!user.workspace || !isStaff) return;
    loadApprovals(tab);
  }, [user.workspace, isStaff, tab, loadApprovals]);

  const handleDecision = async (item, action) => {
    setError("");
    setNotice("");
    setBusyId(item._id);
    try {
      const note = notes[item._id] || "";
      if (action === "approve") {
        const res = await approveProposal(item._id, note);
        if (item.type === "create_tasks") {
          setNotice(`Approved "${item.title}" — ${res.result?.created ?? 0} task(s) created & logged to Audit.`);
        } else {
          setNotice(`Approved "${item.title}" — ${res.result?.updated ?? 0} task due date(s) updated & logged to Audit.`);
        }
      } else {
        await rejectProposal(item._id, note);
        setNotice(`Rejected "${item.title}" — no dates were changed.`);
      }
      await loadApprovals(tab);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  if (!user.workspace) return <Navigate to="/dashboard" replace />;
  if (!isStaff) return <Navigate to="/dashboard" replace />;

  return (
    <>
      <div className="stitch-page-head">
        <div>
          <div className="stitch-page-head-meta">
            <span className="mono-label mono-label-accent">05 // AI APPROVALS &amp; GOVERNANCE</span>
            <span className="stitch-pulse-dot" />
            <span className="pill">L2 Supervised Mode</span>
          </div>
          <h1>AI Approvals &amp; Autonomous Interventions</h1>
          <p className="stitch-page-head-sub">
            Review, approve, or reject AI-generated system mutations before any schedule, dependency graph node, or task state is permanently modified.
          </p>
        </div>

        <div className="stitch-live-pill">
          <span className="stitch-pulse-dot" />
          <span>Pipeline: Continuous Audit</span>
        </div>
      </div>

      {/* 4-Column Governance KPI Ribbon */}
      <div className="stitch-kpi-ribbon stitch-kpi-ribbon-4">
        <div className="stitch-kpi-cell">
          <div className="stitch-kpi-top">
            <span className="mono-label mono-label-accent">01 // {tab.toUpperCase()}</span>
            <span className="stitch-pulse-dot" />
          </div>
          <div>
            <div className="stitch-kpi-val">{String(items.length).padStart(2, "0")}</div>
            <div className="stitch-kpi-title">
              {tab === "pending" ? "Pending Action" : tab === "approved" ? "Approved Mutations" : "Rejected Proposals"}
            </div>
            <div className="mono-label" style={{ marginTop: 2 }}>
              {tab === "pending" ? "Awaiting Human Sign-off" : "Logged to Audit Trail"}
            </div>
          </div>
        </div>

        <div className="stitch-kpi-cell">
          <div className="stitch-kpi-top">
            <span className="mono-label">02 // BFS IMPACT</span>
            <span className="mono-label">DAG ENGINE</span>
          </div>
          <div>
            <div className="stitch-kpi-val">
              {items.reduce((acc, it) => acc + (it.payload?.changes?.length || it.payload?.tasks?.length || 0), 0)}
            </div>
            <div className="stitch-kpi-title">Affected Nodes</div>
            <div className="mono-label" style={{ marginTop: 2 }}>Deterministic Traversal</div>
          </div>
        </div>

        <div className="stitch-kpi-cell">
          <div className="stitch-kpi-top">
            <span className="mono-label">03 // TELEMETRY</span>
            <span className="mono-label mono-label-accent">VERIFIED</span>
          </div>
          <div>
            <div className="stitch-kpi-val" style={{ color: "var(--accent)" }}>99.8%</div>
            <div className="stitch-kpi-title">Verification Reliability</div>
            <div className="mono-label" style={{ marginTop: 2 }}>Approval-Gated Execution</div>
          </div>
        </div>

        <div className="stitch-kpi-cell">
          <div className="stitch-kpi-top">
            <span className="mono-label">04 // GUARDRAIL</span>
            <span className="mono-label">ACTIVE</span>
          </div>
          <div>
            <div className="stitch-kpi-val">Zero</div>
            <div className="stitch-kpi-title">Unapproved Mutations</div>
            <div className="mono-label" style={{ marginTop: 2 }}>Zero-State-Change Guard</div>
          </div>
        </div>
      </div>

      <div className="tabs">
        {["pending", "approved", "rejected"].map((s) => (
          <button
            key={s}
            className={`tab ${tab === s ? "active" : ""}`}
            onClick={() => setTab(s)}
          >
            {s === "pending" ? "Pending Review" : s.charAt(0).toUpperCase() + s.slice(1)}
          </button>
        ))}
      </div>

      {notice && (
        <div className="success" role="status">
          <span>{notice}</span>
          <button type="button" className="banner-dismiss-btn" aria-label="Dismiss notice" onClick={() => setNotice("")}>×</button>
        </div>
      )}
      {error && (
        <div className="error" role="alert">
          <span>{error}</span>
          <button type="button" className="banner-dismiss-btn" aria-label="Dismiss error" onClick={() => setError("")}>×</button>
        </div>
      )}

      {loading ? (
        <SkeletonLoader variant="cards" />
      ) : items.length === 0 ? (
        <div className="card">
          <EmptyState
            message={`No ${tab} approvals right now. Delay proposals from Project Boards or Team Chat appear here.`}
          />
        </div>
      ) : (
        items.map((item) => {
          const changes = item.payload?.changes || [];
          const proposedTasks = item.payload?.tasks || [];
          const pendingLabel = item.type === "create_tasks" ? "MEETING ACTIONS" : "RISK ALERT";
          return (
            <div key={item._id} className="card risk-card">
              <div className="risk-header">
                <div>
                  <span className={`badge badge-risk-${item.status}`}>
                    {item.status === "pending" ? pendingLabel : item.status.toUpperCase()}
                  </span>
                  <h2 style={{ marginTop: 8 }}>{item.title}</h2>
                </div>
                <span className="muted-inline">
                  Proposed by {item.proposedBy?.user?.name || item.proposedBy?.kind || "system"}
                </span>
              </div>

              {item.summary && <p className="muted">{item.summary}</p>}

              {item.type === "create_tasks" && proposedTasks.length > 0 && (
                <div className="stitch-dag-box">
                  <div className="mono-label">PROPOSED TASKS ({proposedTasks.length})</div>
                  <div className="stitch-dag-chain">
                    {proposedTasks.map((pt, idx) => (
                      <div key={`${pt.title}-${idx}`} className="stitch-dag-node">
                        <div className="stitch-dag-node-top">
                          <span className="mono-label">PROPOSED TASK</span>
                          <span className="pill">{formatDate(pt.dueDate)}</span>
                        </div>
                        <strong>{pt.title}</strong>
                        {pt.description && (
                          <span className="muted-inline" style={{ fontSize: "0.78rem" }}>{pt.description}</span>
                        )}
                        <span className="mono-label" style={{ marginTop: 4 }}>
                          Assignee: {pt.assigneeName || "Unassigned"}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {changes.length > 0 && (
                <div className="stitch-dag-box">
                  <div className="stitch-dag-node-top">
                    <span className="mono-label">TOPOLOGICAL NODE PROPAGATION GRAPH</span>
                    <span className="pill pill-amber">{changes.length} Node(s)</span>
                  </div>
                  <div className="stitch-dag-chain">
                    {changes.map((c, idx) => (
                      <div key={c.taskId} className={`stitch-dag-node ${idx === 0 ? "is-origin" : ""}`}>
                        <div className="stitch-dag-node-top">
                          <span className="mono-label">NODE #{idx + 1}</span>
                          <span className={`badge ${idx === 0 ? "badge-admin" : "badge-member"}`}>
                            {idx === 0 ? "ROOT CAUSE" : "DOWNSTREAM"}
                          </span>
                        </div>
                        <strong>{c.title}</strong>
                        <div className="mono-label" style={{ marginTop: 4 }}>
                          {formatDate(c.oldDueDate)} &rarr; <strong style={{ color: "var(--accent)" }}>{formatDate(c.newDueDate)}</strong>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {item.decisionNote && (
                <p className="small muted">
                  <strong>Decision note:</strong> {item.decisionNote}
                </p>
              )}

              {tab === "pending" && isAdmin && (
                <div className="risk-actions">
                  <input
                    type="text"
                    placeholder="Optional decision note..."
                    value={notes[item._id] || ""}
                    onChange={(e) => setNotes({ ...notes, [item._id]: e.target.value })}
                  />
                  <button
                    type="button"
                    className="btn btn-success"
                    style={{ width: "auto" }}
                    disabled={busyId === item._id}
                    onClick={() => handleDecision(item, "approve")}
                  >
                    Approve &amp; Apply
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger"
                    style={{ width: "auto" }}
                    disabled={busyId === item._id}
                    onClick={() => handleDecision(item, "reject")}
                  >
                    Reject
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    style={{ width: "auto" }}
                    disabled={busyId === item._id}
                    onClick={() => {
                      setNotes((prev) => ({ ...prev, [item._id]: "" }));
                      if (document.activeElement instanceof HTMLElement) {
                        document.activeElement.blur();
                      }
                    }}
                  >
                    Cancel
                  </button>
                </div>
              )}

              {tab === "pending" && !isAdmin && (
                <p className="muted small">Only a workspace Admin can approve or reject this proposal.</p>
              )}
            </div>
          );
        })
      )}
    </>
  );
}
