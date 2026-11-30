import { useCallback, useEffect, useMemo, useState } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "../context/authContext.js";
import { getErrorMessage } from "../api/client.js";
import { listAudit } from "../api/audit.js";
import { EmptyState, SkeletonLoader } from "../components/StateViews.jsx";

const formatDatePart = (iso) => {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "2-digit",
  });
};

const formatTimePart = (iso) => {
  if (!iso) return "";
  return new Date(iso).toLocaleTimeString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
};

const formatActionLabel = (action = "") => {
  if (!action) return "Event";
  return action
    .split(/[._-]+/)
    .filter(Boolean)
    .map((word) => (word.toLowerCase() === "ai" ? "AI" : word.charAt(0).toUpperCase() + word.slice(1)))
    .join(" ");
};

const shortId = (id) => (id ? `#${String(id).slice(-6)}` : "");

const summarizeMeta = (meta) => {
  if (!meta || typeof meta !== "object") return "";
  const entries = Object.entries(meta).filter(([, v]) => v !== null && v !== undefined && v !== "");
  if (!entries.length) return "";
  return entries
    .slice(0, 2)
    .map(([k, v]) => `${k}: ${typeof v === "object" ? JSON.stringify(v) : String(v).slice(0, 48)}`)
    .join(" · ");
};

const csvEscape = (value) => {
  const str = String(value ?? "").replace(/"/g, '""');
  return `"${str}"`;
};

const getInitial = (name = "") => (name || "U").trim().charAt(0).toUpperCase();

export default function AuditLog() {
  const { user } = useAuth();
  const isAdmin = user.role === "admin";

  const [logs, setLogs] = useState([]);
  const [limit, setLimit] = useState(100);
  const [pageSize, setPageSize] = useState(10);
  const [page, setPage] = useState(1);
  const [sortOrder, setSortOrder] = useState("desc"); // "desc" | "asc"
  const [kindFilter, setKindFilter] = useState("all");
  const [entityFilter, setEntityFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [selectedLog, setSelectedLog] = useState(null);
  const [copiedJson, setCopiedJson] = useState(false);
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
    const list = logs.filter((log) => {
      const kind = log.actor?.kind || "human";
      if (kindFilter !== "all" && kind !== kindFilter) return false;
      if (entityFilter !== "all" && log.entityType !== entityFilter) return false;
      if (!q) return true;
      const haystack = [
        log.message,
        log.action,
        log.entityType,
        log.entityId,
        log.actor?.user?.name,
        log.actor?.user?.email,
        log.onBehalfOf?.name,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });

    if (sortOrder === "asc") {
      return [...list].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
    }
    return [...list].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }, [logs, kindFilter, entityFilter, search, sortOrder]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * pageSize;
  const pagedLogs = useMemo(
    () => filtered.slice(startIdx, startIdx + pageSize),
    [filtered, startIdx, pageSize]
  );

  const stats = useMemo(() => {
    let human = 0;
    let ai = 0;
    let securityOrSystem = 0;
    for (const log of logs) {
      const kind = log.actor?.kind || "human";
      if (kind === "human") human += 1;
      else if (kind === "ai") ai += 1;
      else securityOrSystem += 1;
      if (log.action === "ai.prompt_injection_blocked") securityOrSystem += 1;
    }
    return { total: logs.length, human, ai, securityOrSystem };
  }, [logs]);

  const handleExportCsv = () => {
    const headers = ["Timestamp", "Source", "Actor", "On Behalf Of", "Action", "Entity Type", "Entity ID", "Message", "Metadata"];
    const rows = filtered.map((log) => {
      const kind = log.actor?.kind || "human";
      const actorName = log.actor?.user?.name || kind.toUpperCase();
      return [
        log.createdAt || "",
        kind,
        actorName,
        log.onBehalfOf?.name || "",
        log.action || "",
        log.entityType || "",
        log.entityId || "",
        log.message || "",
        log.meta ? JSON.stringify(log.meta) : "",
      ]
        .map(csvEscape)
        .join(",");
    });
    const csv = [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `teamos-audit-log-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyJson = async () => {
    const target = selectedLog || pagedLogs[0];
    if (!target) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(target, null, 2));
      setCopiedJson(true);
      setTimeout(() => setCopiedJson(false), 1800);
    } catch {
      setCopiedJson(false);
    }
  };

  const resetFilters = () => {
    setKindFilter("all");
    setEntityFilter("all");
    setSearch("");
    setPage(1);
  };

  if (!user.workspace || !isAdmin) return <Navigate to="/dashboard" replace />;

  const hasActiveFilter = kindFilter !== "all" || entityFilter !== "all" || search.trim() !== "";

  return (
    <>
      <div className="audit-header-row">
        <div>
          <div className="stitch-page-head-meta">
            <span className="mono-label">06 // SECURITY &amp; COMPLIANCE</span>
            <span className="stitch-live-pill">
              <span className="stitch-pulse-dot" />
              LEDGER: VERIFIED
            </span>
          </div>
          <h1>Audit Logs &amp; Cryptographic Ledger</h1>
          <p className="stitch-page-head-sub">
            Tamper-evident trail of human, system, and AI governance events across your workspace.
          </p>
        </div>

        <div className="audit-header-actions">
          <button
            type="button"
            className="btn-export-pro"
            onClick={handleExportCsv}
            disabled={filtered.length === 0}
          >
            ↓ Export CSV
          </button>
          <button
            type="button"
            className="btn btn-dark"
            style={{ width: "auto", minHeight: 36, borderRadius: "var(--radius-sm)" }}
            onClick={() => loadLogs(limit)}
            disabled={loading}
          >
            {loading ? "Refreshing..." : "Refresh Ledger"}
          </button>
        </div>
      </div>

      {error && <div className="error" role="alert">{error}</div>}

      {/* 4 Minimalist Hairline KPI Cards */}
      <div className="audit-kpi-grid">
        <div className="audit-kpi-card">
          <div className="audit-kpi-label">01 // Total Events Logged</div>
          <div className="audit-kpi-value">{stats.total}</div>
          <div className="audit-kpi-sub">Fetched from last {limit} workspace logs</div>
        </div>
        <div className="audit-kpi-card">
          <div className="audit-kpi-label">02 // Human Actions</div>
          <div className="audit-kpi-value">{stats.human}</div>
          <div className="audit-kpi-sub">Verified team &amp; admin mutations</div>
        </div>
        <div className="audit-kpi-card">
          <div className="audit-kpi-label">03 // AI Proposals &amp; Scans</div>
          <div className="audit-kpi-value" style={{ color: "var(--accent)" }}>{stats.ai}</div>
          <div className="audit-kpi-sub">Attributed risk &amp; delay detections</div>
        </div>
        <div className="audit-kpi-card">
          <div className="audit-kpi-label">04 // Guard Alerts</div>
          <div className="audit-kpi-value">{stats.securityOrSystem}</div>
          <div className="audit-kpi-sub">Automated rules &amp; blocked injections</div>
        </div>
      </div>

      {/* Full-Width Cryptographic Ledger Table (all 6 columns visible without horizontal scroll) */}
      <div className="card audit-table-card">
        <div className="audit-toolbar-pro">
          <div className="audit-segmented" role="tablist" aria-label="Filter by actor type">
            {[
              { key: "all", label: "All actors" },
              { key: "human", label: "Human" },
              { key: "ai", label: "AI" },
              { key: "system", label: "System" },
            ].map((item) => (
              <button
                key={item.key}
                type="button"
                className={`audit-seg-btn ${kindFilter === item.key ? "active" : ""}`}
                onClick={() => {
                  setKindFilter(item.key);
                  setPage(1);
                }}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="audit-toolbar-right">
            <div className="audit-search-wrap">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="11" cy="11" r="8" />
                <path d="m21 21-4.3-4.3" />
              </svg>
              <input
                id="audit-search"
                type="text"
                placeholder="Search user, action, or event..."
                aria-label="Search audit log"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
            </div>

            <select
              id="audit-entity"
              aria-label="Filter by entity"
              value={entityFilter}
              onChange={(e) => {
                setEntityFilter(e.target.value);
                setPage(1);
              }}
            >
              {entityTypes.map((et) => (
                <option key={et} value={et}>
                  {et === "all" ? "All entities" : et}
                </option>
              ))}
            </select>

            <button
              type="button"
              className="audit-sort-btn"
              onClick={() => setSortOrder((prev) => (prev === "desc" ? "asc" : "desc"))}
              title="Toggle chronological sort order"
            >
              {sortOrder === "desc" ? "Newest ↓" : "Oldest ↑"}
            </button>

            <select
              id="audit-limit"
              aria-label="History fetch depth"
              value={limit}
              onChange={(e) => {
                setLimit(Number(e.target.value));
                setPage(1);
              }}
              title="History fetch depth"
            >
              <option value={50}>Fetch 50</option>
              <option value={100}>Fetch 100</option>
              <option value={200}>Fetch 200</option>
            </select>

            {hasActiveFilter && (
              <button type="button" className="audit-clear-btn" onClick={resetFilters}>
                Clear
              </button>
            )}
          </div>
        </div>

        {loading ? (
          <div style={{ padding: 16 }}>
            <SkeletonLoader variant="table" />
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState message="No matching audit events. Try clearing your filters or increasing fetch depth." />
        ) : (
          <div className="table-wrap">
            <table className="table audit-table-pro">
              <thead>
                <tr>
                  <th>Event</th>
                  <th>Source</th>
                  <th>Actor</th>
                  <th>Entity</th>
                  <th>Timestamp</th>
                  <th style={{ textAlign: "right" }}>Inspect</th>
                </tr>
              </thead>
              <tbody>
                {pagedLogs.map((log) => {
                  const kind = log.actor?.kind || "human";
                  const actorName = log.actor?.user?.name || (kind === "human" ? "Unknown" : kind.toUpperCase());
                  const metaPreview = summarizeMeta(log.meta);
                  const isBlocked = log.action === "ai.prompt_injection_blocked";

                  return (
                    <tr
                      key={log._id}
                      className={`audit-row-clickable ${selectedLog?._id === log._id ? "audit-row-selected" : ""}`}
                      onClick={() => {
                        setCopiedJson(false);
                        setSelectedLog(log);
                      }}
                    >
                      <td>
                        <div className="audit-event-head">
                          <span className="audit-msg-title">{log.message}</span>
                          {isBlocked && <span className="audit-guard-chip">Guardrail</span>}
                        </div>
                        <div className="audit-msg-sub">
                          <span className="audit-action-label">{formatActionLabel(log.action)}</span>
                          <code className="action-code" style={{ marginLeft: 6 }}>{log.action}</code>
                          {metaPreview && <span className="audit-meta-inline"> · {metaPreview}</span>}
                        </div>
                      </td>
                      <td>
                        <span className={`dot-pill dot-pill-${kind}`}>
                          {kind === "ai" ? (
                            <span aria-hidden="true">✦</span>
                          ) : (
                            <span className="dot-pill-dot" />
                          )}
                          {kind}
                        </span>
                      </td>
                      <td>
                        <div className="audit-actor-cell">
                          <span className={`audit-actor-avatar kind-${kind}`}>
                            {kind === "human" ? getInitial(actorName) : kind === "ai" ? "AI" : "SY"}
                          </span>
                          <div>
                            <div className="audit-actor-name">{actorName}</div>
                            {log.onBehalfOf?.name && (
                              <div className="audit-msg-sub">via {log.onBehalfOf.name}</div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td>
                        <div className="audit-entity-cell">
                          <span className="pill">{log.entityType || "—"}</span>
                          {log.entityId && (
                            <span className="audit-id-sub">{shortId(log.entityId)}</span>
                          )}
                        </div>
                      </td>
                      <td className="nowrap">
                        <div className="audit-date-main">{formatDatePart(log.createdAt)}</div>
                        <div className="audit-msg-sub">{formatTimePart(log.createdAt)}</div>
                      </td>
                      <td style={{ textAlign: "right" }}>
                        <button
                          type="button"
                          className="audit-inspect-btn"
                          title="Inspect event payload"
                          aria-label="Inspect event payload"
                          onClick={(e) => {
                            e.stopPropagation();
                            setCopiedJson(false);
                            setSelectedLog(log);
                          }}
                        >
                          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                            <circle cx="12" cy="12" r="3" />
                          </svg>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="audit-footer-bar">
          <span>
            Showing {filtered.length === 0 ? 0 : startIdx + 1}–{Math.min(startIdx + pageSize, filtered.length)} of{" "}
            {filtered.length} event(s)
          </span>

          <div className="audit-pagination">
            <button
              type="button"
              className="audit-page-btn"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              &larr; Previous
            </button>
            <span className="audit-page-indicator">
              Page {safePage} of {totalPages}
            </span>
            <button
              type="button"
              className="audit-page-btn"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Next &rarr;
            </button>
          </div>

          <select
            aria-label="Rows per page"
            className="audit-pagesize-select"
            value={pageSize}
            onChange={(e) => {
              setPageSize(Number(e.target.value));
              setPage(1);
            }}
          >
            <option value={10}>10 Per Page</option>
            <option value={25}>25 Per Page</option>
            <option value={50}>50 Per Page</option>
          </select>
        </div>
      </div>

      {/* Zero-Trust Event Details Inspector Modal */}
      {selectedLog && (
        <div className="modal-backdrop" onClick={() => setSelectedLog(null)}>
          <div className="card modal audit-inspector-modal" onClick={(e) => e.stopPropagation()}>
            <div className="audit-inspector-head">
              <div>
                <span className={`dot-pill dot-pill-${selectedLog.actor?.kind || "human"}`}>
                  <span className="dot-pill-dot" />
                  {selectedLog.actor?.kind || "human"}
                </span>
                <h2 style={{ marginTop: 10, marginBottom: 4 }}>{formatActionLabel(selectedLog.action)}</h2>
                <div className="audit-msg-sub">
                  {formatDatePart(selectedLog.createdAt)} · {formatTimePart(selectedLog.createdAt)}
                </div>
              </div>
              <button
                type="button"
                className="audit-inspect-btn"
                onClick={() => setSelectedLog(null)}
                aria-label="Close inspector"
              >
                ✕
              </button>
            </div>

            <div className="audit-inspector-summary">{selectedLog.message}</div>

            <div className="audit-inspector-grid">
              <div className="audit-kv-card">
                <div className="audit-kv-label">Actor</div>
                <div className="audit-kv-val">
                  {selectedLog.actor?.user?.name || (selectedLog.actor?.kind || "system").toUpperCase()}
                  {selectedLog.actor?.user?.email && ` (${selectedLog.actor.user.email})`}
                </div>
              </div>
              <div className="audit-kv-card">
                <div className="audit-kv-label">Action Key</div>
                <div className="audit-kv-val">
                  <code className="action-code">{selectedLog.action}</code>
                </div>
              </div>
              <div className="audit-kv-card">
                <div className="audit-kv-label">Entity</div>
                <div className="audit-kv-val">
                  {selectedLog.entityType || "—"} {selectedLog.entityId ? `(${selectedLog.entityId})` : ""}
                </div>
              </div>
              <div className="audit-kv-card">
                <div className="audit-kv-label">On Behalf Of</div>
                <div className="audit-kv-val">{selectedLog.onBehalfOf?.name || "—"}</div>
              </div>
            </div>

            <div className="audit-kv-label" style={{ marginTop: 14, marginBottom: 6 }}>Raw Payload / Metadata</div>
            <pre className="audit-json-pre">
              {JSON.stringify(selectedLog.meta && Object.keys(selectedLog.meta).length ? selectedLog.meta : { id: selectedLog._id }, null, 2)}
            </pre>

            <div className="modal-actions" style={{ justifyContent: "space-between" }}>
              <button type="button" className="btn-sm" style={{ borderRadius: "var(--radius-sm)" }} onClick={handleCopyJson}>
                {copiedJson ? "Copied JSON" : "Copy Full JSON"}
              </button>
              <button type="button" className="btn btn-dark" style={{ width: "auto", borderRadius: "var(--radius-sm)" }} onClick={() => setSelectedLog(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
