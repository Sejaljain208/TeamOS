import { useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { useAuth } from "../context/authContext.js";
import { getErrorMessage } from "../api/client.js";
import {
  deleteMessage,
  editMessage,
  listMessages,
  sendMessage,
  toggleReaction,
} from "../api/messages.js";
import { createWorkspaceSocket } from "../api/socket.js";
import { EmptyState, SkeletonLoader } from "../components/StateViews.jsx";

const QUICK_REACTIONS = ["👍", "❤️", "😂", "🔥", "👀"];

const formatTime = (iso) =>
  iso ? new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "";

const getInitial = (name = "") => (name || "U").trim().charAt(0).toUpperCase();

export default function Chat() {
  const { user } = useAuth();
  const isStaff = user.role === "admin" || user.role === "reviewer";
  const isAdmin = user.role === "admin";

  const [messages, setMessages] = useState([]);
  const [online, setOnline] = useState([]);
  const [connected, setConnected] = useState(false);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [banner, setBanner] = useState(null); // { kind: "risk" | "blocked", text }
  const [msgSearch, setMsgSearch] = useState("");
  const [msgFilter, setMsgFilter] = useState("all"); // "all" | "risk" | "blocked"

  // Per-message edit, delete, and reaction states
  const [editingId, setEditingId] = useState(null);
  const [editText, setEditText] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [copiedMsgId, setCopiedMsgId] = useState(null);

  const bottomRef = useRef(null);
  const prevCountRef = useRef(0);

  const applyRiskBanner = (risk) => {
    if (risk?.status === "risk_created") {
      setBanner({
        kind: "risk",
        text: `AI detected a delay and created a Risk Alert proposal: "${risk.approval.title}" (${risk.affectedCount} task(s) affected). No dates changed yet.`,
      });
    } else if (risk?.status === "injection_blocked") {
      setBanner({
        kind: "blocked",
        text: risk.reason,
      });
    }
  };

  useEffect(() => {
    if (!user.workspace) return;
    let cancelled = false;

    listMessages("general")
      .then((data) => {
        if (!cancelled) {
          setMessages(data);
          setError("");
        }
      })
      .catch((err) => {
        if (!cancelled) setError(getErrorMessage(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    const socket = createWorkspaceSocket();

    socket.on("connect", () => setConnected(true));
    socket.on("disconnect", () => setConnected(false));
    socket.on("presence:update", (users) => setOnline(users || []));
    socket.on("chat:message", (incoming) => {
      setMessages((prev) => {
        if (prev.some((m) => m._id === incoming._id)) return prev;
        return [...prev, incoming];
      });
    });
    socket.on("chat:message:updated", (updated) => {
      setMessages((prev) => prev.map((m) => (m._id === updated._id ? updated : m)));
    });
    socket.on("chat:message:deleted", ({ _id }) => {
      setMessages((prev) => prev.filter((m) => m._id !== _id));
    });

    return () => {
      cancelled = true;
      socket.disconnect();
    };
  }, [user.workspace]);

  // Auto-scroll only when new messages arrive (never jump while reacting or editing older messages)
  useEffect(() => {
    if (messages.length > prevCountRef.current) {
      bottomRef.current?.scrollIntoView({ behavior: prevCountRef.current === 0 ? "auto" : "smooth" });
    }
    prevCountRef.current = messages.length;
  }, [messages.length]);

  const counts = useMemo(() => {
    const risk = messages.filter((m) => Boolean(m.meta?.riskApprovalId)).length;
    const blocked = messages.filter((m) => Boolean(m.meta?.promptInjectionBlocked)).length;
    return { all: messages.length, risk, blocked };
  }, [messages]);

  const visibleMessages = useMemo(() => {
    const q = msgSearch.trim().toLowerCase();
    return messages.filter((m) => {
      if (msgFilter === "risk" && !m.meta?.riskApprovalId) return false;
      if (msgFilter === "blocked" && !m.meta?.promptInjectionBlocked) return false;
      if (!q) return true;
      return `${m.text || ""} ${m.sender?.name || ""}`.toLowerCase().includes(q);
    });
  }, [messages, msgSearch, msgFilter]);

  const lastMsg = messages[messages.length - 1];

  const onSend = async (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    setError("");
    setBanner(null);
    setSending(true);
    try {
      const { message, risk } = await sendMessage(text.trim(), "general");
      setMessages((prev) => (prev.some((m) => m._id === message._id) ? prev : [...prev, message]));
      setText("");
      applyRiskBanner(risk);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSending(false);
    }
  };

  const startEdit = (m) => {
    setError("");
    setConfirmDeleteId(null);
    setEditingId(m._id);
    setEditText(m.text);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditText("");
  };

  const onSaveEdit = async (e, id) => {
    e.preventDefault();
    if (!editText.trim()) return;
    setError("");
    setSavingEdit(true);
    try {
      const { message, risk } = await editMessage(id, editText.trim());
      setMessages((prev) => prev.map((m) => (m._id === message._id ? message : m)));
      cancelEdit();
      applyRiskBanner(risk);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSavingEdit(false);
    }
  };

  const onDeleteMessage = async (id) => {
    setError("");
    setDeletingId(id);
    try {
      await deleteMessage(id);
      setMessages((prev) => prev.filter((m) => m._id !== id));
      setConfirmDeleteId(null);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setDeletingId(null);
    }
  };

  const onToggleReaction = async (id, emoji) => {
    setError("");
    try {
      const { message } = await toggleReaction(id, emoji);
      setMessages((prev) => prev.map((m) => (m._id === message._id ? message : m)));
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const onCopyMessage = async (m) => {
    try {
      await navigator.clipboard.writeText(m.text || "");
      setCopiedMsgId(m._id);
      setTimeout(() => setCopiedMsgId((cur) => (cur === m._id ? null : cur)), 1500);
    } catch {
      setCopiedMsgId(null);
    }
  };

  if (!user.workspace) return <Navigate to="/dashboard" replace />;

  return (
    <>
      {error && <div className="error" role="alert">{error}</div>}
      {banner?.kind === "risk" && (
        <div className="risk-banner" role="status">
          <span>{banner.text}</span>
          {isStaff && <Link to="/approvals">Open Approvals &rarr;</Link>}
        </div>
      )}
      {banner?.kind === "blocked" && (
        <div className="error" role="alert">
          <strong>Prompt-Injection Guard:</strong> {banner.text}
        </div>
      )}

      {/* Two-pane Split Messages Inbox + Scrollable Conversation Thread */}
      <div className="msg-shell-pro">
        {/* Left Pane: Search, Filter Tabs, Active Channel & Online Teammates */}
        <div className="msg-sidebar">
          <div className="msg-sidebar-head">
            <h2>Messages</h2>
            <span className={`pill ${connected ? "pill-online" : ""}`}>
              {connected ? "Live" : "Connecting..."}
            </span>
          </div>

          <input
            type="text"
            className="msg-search-input"
            placeholder="Search messages..."
            aria-label="Search messages"
            value={msgSearch}
            onChange={(e) => setMsgSearch(e.target.value)}
          />

          <div className="msg-filter-tabs" role="tablist" aria-label="Message filters">
            <button
              type="button"
              className={`msg-filter-tab ${msgFilter === "all" ? "active" : ""}`}
              onClick={() => setMsgFilter("all")}
            >
              <span>All</span>
              <span className="msg-filter-badge">{counts.all}</span>
            </button>
            <button
              type="button"
              className={`msg-filter-tab ${msgFilter === "risk" ? "active" : ""}`}
              onClick={() => setMsgFilter("risk")}
            >
              <span>Risks</span>
              <span className="msg-filter-badge">{counts.risk}</span>
            </button>
            <button
              type="button"
              className={`msg-filter-tab ${msgFilter === "blocked" ? "active" : ""}`}
              onClick={() => setMsgFilter("blocked")}
            >
              <span>Blocked</span>
              <span className="msg-filter-badge">{counts.blocked}</span>
            </button>
          </div>

          <button
            type="button"
            className="msg-thread-item active"
            onClick={() => setMsgFilter("all")}
          >
            <div className="user-avatar">#</div>
            <div className="msg-thread-meta">
              <div className="msg-thread-top">
                <span>#general</span>
                <span className="muted-inline" style={{ fontSize: "0.72rem" }}>
                  {lastMsg ? formatTime(lastMsg.createdAt) : "Today"}
                </span>
              </div>
              <div className="msg-thread-sub">
                {lastMsg ? `${lastMsg.sender?.name || "Team"}: ${lastMsg.text}` : "Workspace channel"}
              </div>
            </div>
          </button>

          <div className="msg-online-section">
            <div className="msg-section-label">Online Now ({online.length})</div>
            {online.length === 0 ? (
              <p className="muted-inline" style={{ fontSize: "0.82rem", margin: 0 }}>Just you</p>
            ) : (
              online.map((u) => (
                <div key={u._id} className="msg-thread-item" style={{ cursor: "default" }}>
                  <div className="user-avatar" style={{ width: 28, height: 28, fontSize: "0.75rem" }}>
                    {getInitial(u.name)}
                  </div>
                  <div className="msg-thread-meta">
                    <div className="msg-thread-top">
                      <span>{u.name}</span>
                      <span className="dot-online" title="Online" />
                    </div>
                    <div className="msg-thread-sub" style={{ textTransform: "capitalize" }}>{u.role}</div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Right Pane: Conversation Header, Scrollable Message Stream & Composer */}
        <div className="msg-thread">
          <div className="msg-thread-header">
            <div>
              <div className="msg-thread-title">#general — Team Chat</div>
              <div className="msg-thread-status">
                Mentioning a task delay creates an AI Risk Alert proposal (approval-gated)
              </div>
            </div>
            <span className={`pill ${connected ? "pill-online" : ""}`}>
              {online.length} online
            </span>
          </div>

          <div className="msg-stream">
            <span className="msg-day-divider">Workspace Live Channel</span>

            {loading ? (
              <SkeletonLoader variant="chat" />
            ) : visibleMessages.length === 0 ? (
              <EmptyState
                message={
                  messages.length === 0
                    ? "No messages yet. Say hello to your team!"
                    : "No messages match your filter."
                }
              />
            ) : (
              visibleMessages.map((m) => {
                const mine = m.sender && String(m.sender._id) === String(user._id);
                const canEdit = mine;
                const canDelete = mine || isAdmin;
                const senderName = m.sender?.name || "Unknown";
                const reactions = Array.isArray(m.reactions) ? m.reactions : [];
                const isEditing = editingId === m._id;

                return (
                  <div key={m._id} className={`msg-bubble-row ${mine ? "mine" : ""}`}>
                    <div
                      className="jira-avatar-sm"
                      title={senderName}
                      style={{ flexShrink: 0 }}
                    >
                      {getInitial(senderName)}
                    </div>
                    <div className="msg-bubble-wrap">
                      {!isEditing && (
                        <div
                          className={`msg-floating-toolbar ${confirmDeleteId === m._id ? "is-open" : ""}`}
                          role="toolbar"
                          aria-label="Message actions"
                        >
                          {QUICK_REACTIONS.map((emoji) => (
                            <button
                              key={emoji}
                              type="button"
                              className="msg-float-emoji"
                              title={`React with ${emoji}`}
                              onClick={() => onToggleReaction(m._id, emoji)}
                            >
                              {emoji}
                            </button>
                          ))}

                          <span className="msg-toolbar-sep" aria-hidden="true" />

                          <button
                            type="button"
                            className="msg-float-icon"
                            title={copiedMsgId === m._id ? "Copied" : "Copy text"}
                            aria-label="Copy message text"
                            onClick={() => onCopyMessage(m)}
                          >
                            {copiedMsgId === m._id ? (
                              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                <polyline points="20 6 9 17 4 12" />
                              </svg>
                            ) : (
                              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                <rect x="9" y="9" width="13" height="13" rx="2" />
                                <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                              </svg>
                            )}
                          </button>

                          {canEdit && (
                            <button
                              type="button"
                              className="msg-float-icon"
                              title="Edit message"
                              aria-label="Edit message"
                              onClick={() => startEdit(m)}
                            >
                              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                <path d="M12 20h9" />
                                <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
                              </svg>
                            </button>
                          )}

                          {canDelete && (
                            confirmDeleteId === m._id ? (
                              <span className="msg-delete-confirm">
                                <button
                                  type="button"
                                  className="msg-action-btn msg-action-danger"
                                  disabled={deletingId === m._id}
                                  onClick={() => onDeleteMessage(m._id)}
                                >
                                  {deletingId === m._id ? "..." : "Confirm"}
                                </button>
                                <button
                                  type="button"
                                  className="msg-action-btn"
                                  onClick={() => setConfirmDeleteId(null)}
                                >
                                  Cancel
                                </button>
                              </span>
                            ) : (
                              <button
                                type="button"
                                className="msg-float-icon msg-float-danger"
                                title="Delete message"
                                aria-label="Delete message"
                                onClick={() => setConfirmDeleteId(m._id)}
                              >
                                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                  <polyline points="3 6 5 6 21 6" />
                                  <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                                  <path d="M10 11v6" />
                                  <path d="M14 11v6" />
                                </svg>
                              </button>
                            )
                          )}
                        </div>
                      )}

                      <div className="msg-bubble">
                        {!mine && (
                          <div className="msg-bubble-sender">
                            <span>{senderName}</span>
                            {m.sender?.role && (
                              <span className={`badge badge-${m.sender.role}`}>{m.sender.role}</span>
                            )}
                          </div>
                        )}

                        {isEditing ? (
                          <form className="msg-edit-box" onSubmit={(e) => onSaveEdit(e, m._id)}>
                            <input
                              type="text"
                              value={editText}
                              onChange={(e) => setEditText(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Escape") cancelEdit();
                              }}
                              autoFocus
                              disabled={savingEdit}
                              aria-label="Edit message text"
                            />
                            <div className="msg-edit-actions">
                              <button
                                type="submit"
                                className="btn-sm btn-primary-sm"
                                disabled={savingEdit || !editText.trim()}
                              >
                                {savingEdit ? "Saving..." : "Save"}
                              </button>
                              <button
                                type="button"
                                className="btn-sm"
                                onClick={cancelEdit}
                                disabled={savingEdit}
                              >
                                Cancel
                              </button>
                            </div>
                          </form>
                        ) : (
                          <div className="msg-bubble-text">{m.text}</div>
                        )}

                        {m.meta?.riskApprovalId && (
                          <div className="chat-tag chat-tag-risk">
                            AI Risk Proposal Created ({m.meta.affectedCount} task(s) affected)
                            {isStaff && (
                              <>
                                {" · "}
                                <Link to="/approvals">Review in Approvals &rarr;</Link>
                              </>
                            )}
                          </div>
                        )}

                        {m.meta?.promptInjectionBlocked && (
                          <div className="chat-tag chat-tag-blocked">
                            Prompt-Injection Guard: Suspicious instruction ignored — no AI action taken.
                          </div>
                        )}
                      </div>

                      {reactions.length > 0 && (
                        <div className="msg-reactions-row">
                          {reactions.map((r) => {
                            const users = Array.isArray(r.users) ? r.users : [];
                            const reactedByMe = users.some((uid) => String(uid) === String(user._id));
                            return (
                              <button
                                key={r.emoji}
                                type="button"
                                className={`msg-reaction-pill ${reactedByMe ? "reacted" : ""}`}
                                onClick={() => onToggleReaction(m._id, r.emoji)}
                                title={reactedByMe ? "Remove reaction" : "Add reaction"}
                              >
                                <span>{r.emoji}</span>
                                <span>{users.length}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}

                      <span className="msg-bubble-time">
                        {formatTime(m.createdAt)}
                        {m.editedAt && <span className="msg-edited-label"> · edited</span>}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
            <div ref={bottomRef} />
          </div>

          <form className="msg-composer" onSubmit={onSend}>
            <input
              type="text"
              placeholder='Type a message... (e.g. "Build Payment API is delayed by 3 days")'
              value={text}
              onChange={(e) => setText(e.target.value)}
              disabled={sending}
            />
            <button className="btn" style={{ width: "auto" }} type="submit" disabled={sending || !text.trim()}>
              {sending ? "Sending..." : "Send"}
            </button>
          </form>
        </div>
      </div>
    </>
  );
}
