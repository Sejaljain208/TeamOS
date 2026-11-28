import { useCallback, useEffect, useMemo, useState } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "../context/authContext.js";
import { getErrorMessage } from "../api/client.js";
import { listAudit } from "../api/audit.js";

const formatDateTime = (iso) => {
  if (!iso) return "—";
  const d = new Date(iso);
  return d.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
};

const formatMeta = (meta) => {
  if (!meta || typeof meta !== "object") return "";
  const entries = Object.entries(meta).filter(([, v]) => v !== null && v !== undefined && v !== "");
  if (!entries.length) return "";
  return entries
    .map(([k, v]) => `${k}: ${typeof v === "object" ? JSON.stringify(v) : v}`)
    .join(" · ");
};

export default function AuditLog() {
  const { user } = useAuth();
  const isAdmin = user.role === "admin";

  const [logs, setLogs] = useState([]);
  const [limit, setLimit] = useState(100);
  const [kindFilter, setKindFilter] = useState("all");
  const [entityFilter, setEntityFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadLogs = useCallback(async (maxRows) => {
    setLoading(true);
    try {
      const data = await listAudit(maxRows);
      setLogs(data);
      setError("");
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!user.workspace || !isAdmin) return;
    loadLogs(limit);
  }, [user.workspace, isAdmin, limit, loadLogs]);

  const entityTypes = useMemo(() => {
    const set = new Set(logs.map((l) => l.entityType).filter(Boolean));
    return ["all", ...Array.from(set).sort()];
  }, [logs]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((log) => {
      const kind = log.actor?.kind || "human";
      if (kindFilter !== "all" && kind !== kindFilter) return false;
      if (entityFilter !== "all" && log.entityType !== entityFilter) return false;
      if (!q) return true;
      const haystack = [
        log.message,
        log.action,
        log.entityType,
        log.actor?.user?.name,
        log.onBehalfOf?.name,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [logs, kindFilter, entityFilter, search]);

  const stats = useMemo(() => {
    let human = 0;
    let automated = 0;
    let approvals = 0;
    for (const log of logs) {
      if ((log.actor?.kind || "human") === "human") human += 1;
      else automated += 1;
      if (log.action?.startsWith("approval.")) approvals += 1;
    }
    return { total: logs.length, human, automated, approvals };
  }, [logs]);

  if (!user.workspace || !isAdmin) return <Navigate to="/" replace />;

  return (
    <>
      <div className="board-header">
        <div>
          <h1>Audit Log</h1>
          <p className="muted">
            Complete, tamper-evident trail of human, system, and AI actions across your workspace (Admin only).
          </p>
        </div>
        <button
          className="btn btn-ghost"
          onClick={() => loadLogs(limit)}
          disabled={loading}
        >
          {loading ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      {error && <div className="error" role="alert">{error}</div>}

      <div className="audit-stats">
        <div className="card stat-card">
          <span className="muted-inline">Total Events</span>
          <strong>{stats.total}</strong>
        </div>
        <div className="card stat-card">
          <span className="muted-inline">Human Actions</span>
          <strong>{stats.human}</strong>
        </div>
        <div className="card stat-card">
          <span className="muted-inline">AI / System Actions</span>
          <strong>{stats.automated}</strong>
        </div>
        <div className="card stat-card">
          <span className="muted-inline">Approvals Decided</span>
          <strong>{stats.approvals}</strong>
        </div>
      </div>

      <div className="card">
        <div className="audit-controls">
          <div className="field">
            <label htmlFor="audit-search">Search</label>
            <input
              id="audit-search"
              type="text"
              placeholder="Search message, user, or action..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="audit-kind">Actor Type</label>
            <select
              id="audit-kind"
              value={kindFilter}
              onChange={(e) => setKindFilter(e.target.value)}
            >
              <option value="all">All actors</option>
              <option value="human">Human</option>
              <option value="ai">AI</option>
              <option value="system">System</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="audit-entity">Entity</label>
            <select
              id="audit-entity"
              value={entityFilter}
              onChange={(e) => setEntityFilter(e.target.value)}
            >
              {entityTypes.map((et) => (
                <option key={et} value={et}>
                  {et === "all" ? "All entities" : et}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="audit-limit">Rows</label>
            <select
              id="audit-limit"
              value={limit}
              onChange={(e) => setLimit(Number(e.target.value))}
            >
              <option value={50}>Last 50</option>
              <option value={100}>Last 100</option>
              <option value={200}>Last 200</option>
            </select>
          </div>
        </div>

        {loading ? (
          <p className="muted" style={{ marginTop: 12 }}>Loading audit entries...</p>
        ) : filtered.length === 0 ? (
          <p className="muted" style={{ marginTop: 12, marginBottom: 0 }}>
            No matching audit entries found.
          </p>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Actor</th>
                  <th>Action</th>
                  <th>Entity</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((log) => {
                  const kind = log.actor?.kind || "human";
                  const actorName = log.actor?.user?.name || (kind === "human" ? "Unknown" : kind.toUpperCase());
                  const metaText = formatMeta(log.meta);
                  return (
                    <tr key={log._id}>
                      <td className="nowrap muted-inline">{formatDateTime(log.createdAt)}</td>
                      <td>
                        <div className="actor-cell">
                          <span className={`badge badge-actor-${kind}`}>{kind}</span>
                          <span>{actorName}</span>
                        </div>
                        {log.onBehalfOf?.name && (
                          <div className="meta-line">on behalf of {log.onBehalfOf.name}</div>
                        )}
                      </td>
                      <td>
                        <code className="action-code">{log.action}</code>
                      </td>
                      <td>{log.entityType || "—"}</td>
                      <td>
                        <div>{log.message}</div>
                        {metaText && <div className="meta-line">{metaText}</div>}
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
  );
}
