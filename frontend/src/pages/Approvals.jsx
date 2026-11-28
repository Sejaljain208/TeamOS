import { useCallback, useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "../context/authContext.js";
import { getErrorMessage } from "../api/client.js";
import { approveProposal, listApprovals, rejectProposal } from "../api/approvals.js";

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
        setNotice(`Approved "${item.title}" — ${res.result?.updated ?? 0} task due date(s) updated & logged to Audit.`);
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

  if (!user.workspace) return <Navigate to="/" replace />;
  if (!isStaff) return <Navigate to="/" replace />;

  return (
    <>
      <h1>Approvals Inbox</h1>
      <p className="muted">
        Risk Alerts generated from task delays and dependency graph traversal. Changes apply only after Admin approval.
      </p>

      <div className="tabs">
        {["pending", "approved", "rejected"].map((s) => (
          <button
            key={s}
            className={`tab ${tab === s ? "active" : ""}`}
            onClick={() => setTab(s)}
          >
            {s.charAt(0).toUpperCase() + s.slice(1)}
          </button>
        ))}
      </div>

      {notice && <div className="success" role="status">{notice}</div>}
      {error && <div className="error" role="alert">{error}</div>}

      {loading ? (
        <p className="center-note">Loading approvals...</p>
      ) : items.length === 0 ? (
        <div className="card">
          <p className="muted" style={{ marginBottom: 0 }}>
            No {tab} approvals right now.
          </p>
        </div>
      ) : (
        items.map((item) => {
          const changes = item.payload?.changes || [];
          return (
            <div key={item._id} className="card risk-card">
              <div className="risk-header">
                <div>
                  <span className={`badge badge-risk-${item.status}`}>
                    {item.status === "pending" ? "RISK ALERT" : item.status.toUpperCase()}
                  </span>
                  <h2 style={{ marginTop: 8 }}>{item.title}</h2>
                </div>
                <span className="muted-inline">
                  Proposed by {item.proposedBy?.user?.name || item.proposedBy?.kind || "system"}
                </span>
              </div>

              {item.summary && <p className="muted">{item.summary}</p>}

              {changes.length > 0 && (
                <table className="table" style={{ marginBottom: 14 }}>
                  <thead>
                    <tr>
                      <th>Affected Task</th>
                      <th>Current Due Date</th>
                      <th>Proposed New Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {changes.map((c) => (
                      <tr key={c.taskId}>
                        <td>{c.title}</td>
                        <td>{formatDate(c.oldDueDate)}</td>
                        <td><strong>{formatDate(c.newDueDate)}</strong></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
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
                    className="btn btn-success"
                    style={{ width: "auto" }}
                    disabled={busyId === item._id}
                    onClick={() => handleDecision(item, "approve")}
                  >
                    Approve & Apply
                  </button>
                  <button
                    className="btn btn-danger"
                    style={{ width: "auto" }}
                    disabled={busyId === item._id}
                    onClick={() => handleDecision(item, "reject")}
                  >
                    Reject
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
