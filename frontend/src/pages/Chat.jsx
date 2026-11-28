import { useEffect, useRef, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { useAuth } from "../context/authContext.js";
import { getErrorMessage } from "../api/client.js";
import { listMessages, sendMessage } from "../api/messages.js";
import { createWorkspaceSocket } from "../api/socket.js";

const formatTime = (iso) =>
  iso ? new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "";

export default function Chat() {
  const { user } = useAuth();
  const isStaff = user.role === "admin" || user.role === "reviewer";

  const [messages, setMessages] = useState([]);
  const [online, setOnline] = useState([]);
  const [connected, setConnected] = useState(false);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [banner, setBanner] = useState(null); // { kind: "risk" | "blocked", text }

  const bottomRef = useRef(null);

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

    return () => {
      cancelled = true;
      socket.disconnect();
    };
  }, [user.workspace]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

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
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSending(false);
    }
  };

  if (!user.workspace) return <Navigate to="/" replace />;

  return (
    <>
      <div className="board-header">
        <div>
          <h1>Team Chat (#general)</h1>
          <p className="muted">
            Live workspace chat via Socket.io. Mentioning a task delay creates an AI Risk Alert proposal (approval-gated).
          </p>
        </div>
        <span className={`pill ${connected ? "pill-online" : ""}`}>
          {connected ? "Live Connected" : "Connecting..."}
        </span>
      </div>

      {/* Online Presence Bar */}
      <div className="card presence-bar">
        <span className="muted-inline">Online now ({online.length}):</span>
        <div className="presence-list">
          {online.length === 0 ? (
            <span className="muted-inline">Just you</span>
          ) : (
            online.map((u) => (
              <span key={u._id} className="presence-chip">
                <span className="dot-online" />
                {u.name}
                <span className={`badge badge-${u.role}`}>{u.role}</span>
              </span>
            ))
          )}
        </div>
      </div>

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

      <div className="card chat-shell">
        <div className="chat-messages">
          {loading ? (
            <p className="muted">Loading messages...</p>
          ) : messages.length === 0 ? (
            <p className="muted">No messages yet. Say hello to your team!</p>
          ) : (
            messages.map((m) => {
              const mine = m.sender && String(m.sender._id) === String(user._id);
              return (
                <div key={m._id} className={`chat-msg ${mine ? "chat-msg-mine" : ""}`}>
                  <div className="chat-msg-head">
                    <strong>{m.sender?.name || "Unknown"}</strong>
                    {m.sender?.role && (
                      <span className={`badge badge-${m.sender.role}`}>{m.sender.role}</span>
                    )}
                    <span className="muted-inline">{formatTime(m.createdAt)}</span>
                  </div>
                  <div className="chat-msg-text">{m.text}</div>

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
              );
            })
          )}
          <div ref={bottomRef} />
        </div>

        <form className="chat-form" onSubmit={onSend}>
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
    </>
  );
}
