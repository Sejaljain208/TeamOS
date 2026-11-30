import { useCallback, useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "../context/authContext.js";
import { getErrorMessage } from "../api/client.js";
import {
  getMyWorkspace,
  inviteMember,
  updateMemberRole,
  updateMyConnectedApps,
} from "../api/workspaces.js";
import { CODING_PLATFORMS, getConnectedPlatformBadges } from "../utils/platformLinks.js";
import { SkeletonLoader } from "../components/StateViews.jsx";

const buildInviteLink = (email, code) =>
  `${window.location.origin}/register?email=${encodeURIComponent(email)}&invite=${encodeURIComponent(code)}`;

const WORKSPACE_INTEGRATIONS = [
  {
    name: "GitHub PR Sync",
    status: "Connected",
    desc: "Link coding profiles and review pull-request proof links directly in Work Verification.",
  },
  {
    name: "Google Calendar Export",
    status: "Active",
    desc: "One-click .ics timeline downloads and per-task deadline calendar deep links.",
  },
  {
    name: "Realtime Chat",
    status: "Live",
    desc: "Workspace-isolated Socket.io messaging with presence, edits, reactions & deletion.",
  },
  {
    name: "AI Risk Scanner",
    status: "Guarded",
    desc: "Approval-gated BFS delay propagation, meeting extraction & prompt-injection guard.",
  },
];

const EMPTY_APPS = { github: "", gitlab: "", figma: "", leetcode: "", portfolio: "" };

export default function Team() {
  const { user } = useAuth();
  const isAdmin = user.role === "admin";

  const [team, setTeam] = useState(null); // { workspace, members, pendingInvites }
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [invite, setInvite] = useState({ email: "", role: "member" });
  const [inviting, setInviting] = useState(false);

  // Connected coding platforms modal state for the signed-in user
  const [showAppsModal, setShowAppsModal] = useState(false);
  const [appsForm, setAppsForm] = useState(EMPTY_APPS);
  const [savingApps, setSavingApps] = useState(false);

  const loadTeam = useCallback(async () => {
    try {
      setTeam(await getMyWorkspace());
      setError("");
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }, []);

  // Load the team when the page opens.
  useEffect(() => {
    if (!user.workspace) return;
    let cancelled = false;
    getMyWorkspace()
      .then((data) => {
        if (!cancelled) {
          setTeam(data);
          setError("");
        }
      })
      .catch((err) => {
        if (!cancelled) setError(getErrorMessage(err));
      });
    return () => {
      cancelled = true;
    };
  }, [user.workspace]);

  const openAppsModal = () => {
    const me = team?.members?.find((m) => String(m._id) === String(user._id));
    setAppsForm({
      github: me?.connectedApps?.github || "",
      gitlab: me?.connectedApps?.gitlab || "",
      figma: me?.connectedApps?.figma || "",
      leetcode: me?.connectedApps?.leetcode || "",
      portfolio: me?.connectedApps?.portfolio || "",
    });
    setError("");
    setShowAppsModal(true);
  };

  const onSaveApps = async (e) => {
    e.preventDefault();
    setError("");
    setNotice("");
    setSavingApps(true);
    try {
      const res = await updateMyConnectedApps(appsForm);
      setTeam((prev) =>
        prev
          ? {
              ...prev,
              members: prev.members.map((m) =>
                String(m._id) === String(user._id) ? { ...m, connectedApps: res.connectedApps } : m
              ),
            }
          : prev
      );
      setShowAppsModal(false);
      setNotice("Connected coding platforms updated.");
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSavingApps(false);
    }
  };

  const onInvite = async (e) => {
    e.preventDefault();
    setError("");
    setNotice("");
    setInviting(true);
    try {
      const data = await inviteMember(invite.email, invite.role);
      setNotice(
        data.inviteCode
          ? `${data.message}. Invite link: ${buildInviteLink(data.email, data.inviteCode)}`
          : data.message
      );
      setInvite({ email: "", role: invite.role });
      await loadTeam();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setInviting(false);
    }
  };

  const onRoleChange = async (member, role) => {
    setError("");
    setNotice("");
    try {
      await updateMemberRole(member._id, role);
      setTeam((current) => ({
        ...current,
        members: current.members.map((m) => (m._id === member._id ? { ...m, role } : m)),
      }));
      setNotice(`${member.name} is now a ${role}.`);
      await loadTeam();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  if (!user.workspace) return <Navigate to="/dashboard" replace />;
  if (!team && !error) return <SkeletonLoader variant="table" />;

  return (
    <>
      <div className="stitch-page-head">
        <div>
          <div className="stitch-page-head-meta">
            <span className="mono-label">WORKSPACE // 07 • OPERATOR MATRIX &amp; RBAC</span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
            <h1>{team ? team.workspace.name : "Team & Permissions"}</h1>
            {team && (
              <span className="stitch-live-pill">
                <span className="stitch-pulse-dot" />
                {team.members.length} OPERATORS ACTIVE
              </span>
            )}
          </div>
          <p className="stitch-page-head-sub">
            Manage workspace roles, developer platform links, and autonomous AI integrations.
          </p>
        </div>

        <div className="stitch-page-actions">
          <button type="button" className="btn btn-dark" style={{ width: "auto" }} onClick={openAppsModal}>
            Connect Coding Apps
          </button>
        </div>
      </div>

      {notice && <div className="success" role="status">{notice}</div>}
      {error && <div className="error" role="alert">{error}</div>}

      {/* Only admins can invite people */}
      {isAdmin && (
        <form className="card" onSubmit={onInvite}>
          <h2>Invite a teammate</h2>
          <div className="inline-form">
            <div className="field">
              <label htmlFor="invite-email">Email address</label>
              <input
                id="invite-email"
                type="email"
                required
                placeholder="name@company.com"
                value={invite.email}
                onChange={(e) => setInvite({ ...invite, email: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="invite-role">Role</label>
              <select
                id="invite-role"
                value={invite.role}
                onChange={(e) => setInvite({ ...invite, role: e.target.value })}
              >
                <option value="member">Member</option>
                <option value="reviewer">Reviewer</option>
              </select>
            </div>
            <button className="btn" type="submit" disabled={inviting}>
              {inviting ? "Sending..." : "Send invite"}
            </button>
          </div>
        </form>
      )}

      {team && (
        <div className="stitch-team-grid">
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {team.members.map((member) => {
                const badges = getConnectedPlatformBadges(member.connectedApps);
                return (
                  <div key={member._id} className="stitch-operator-row">
                    <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
                      <div className="user-avatar" style={{ width: 40, height: 40, fontSize: "0.9rem" }}>
                        {(member.name || "U").charAt(0).toUpperCase()}
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                          <strong style={{ fontSize: "0.96rem" }}>{member.name}</strong>
                          {member._id === user._id && <span className="you">(you)</span>}
                          <span className={`badge badge-${member.role}`}>{member.role}</span>
                        </div>
                        <div className="muted-inline" style={{ fontSize: "0.8rem" }}>{member.email}</div>
                      </div>
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
                      <div>
                        {badges.length === 0 ? (
                          <span className="mono-label">NO PLATFORMS LINKED</span>
                        ) : (
                          <div className="platform-badge-row">
                            {badges.map((b) => (
                              <a
                                key={b.key}
                                href={b.href}
                                target="_blank"
                                rel="noreferrer"
                                className={`platform-badge platform-${b.key}`}
                                title={`${b.label}: ${b.value}`}
                              >
                                {b.label} ↗
                              </a>
                            ))}
                          </div>
                        )}
                      </div>

                      {isAdmin && member.role !== "admin" ? (
                        <select
                          aria-label={`Role for ${member.name}`}
                          value={member.role}
                          style={{ width: "auto", minHeight: 34, padding: "4px 10px", fontSize: "0.82rem" }}
                          onChange={(e) => onRoleChange(member, e.target.value)}
                        >
                          <option value="member">Member</option>
                          <option value="reviewer">Reviewer</option>
                        </select>
                      ) : (
                        <span className="stitch-live-pill">
                          <span className="stitch-pulse-dot" />
                          ACTIVE
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {team.pendingInvites.length > 0 && (
              <div className="card">
                <div className="mono-label" style={{ marginBottom: 8 }}>PENDING INVITATIONS</div>
                <ul className="list">
                  {team.pendingInvites.map((item) => (
                    <li key={item.email}>
                      {item.email} <span className={`badge badge-${item.role}`}>{item.role}</span>
                      {isAdmin && item.token && (
                        <>
                          {" "}
                          <code className="action-code">{item.token}</code>{" "}
                          <button
                            type="button"
                            className="btn-sm"
                            onClick={() => {
                              navigator.clipboard?.writeText(buildInviteLink(item.email, item.token));
                              setNotice(`Invite link for ${item.email} copied.`);
                            }}
                          >
                            Copy invite link
                          </button>
                        </>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <aside className="card card-warm">
            <div className="dash-card-head">
              <div>
                <div className="mono-label">03 // AUTONOMOUS FLEET</div>
                <h2 className="dash-card-title" style={{ marginTop: 2 }}>Workspace Integrations</h2>
              </div>
              <span className="pill pill-online">LIVE</span>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {WORKSPACE_INTEGRATIONS.map((item) => (
                <div key={item.name} className="integration-tile" style={{ background: "var(--surface)" }}>
                  <div className="integration-tile-head">
                    <strong style={{ fontSize: "0.86rem" }}>{item.name}</strong>
                    <span className="dot-pill dot-pill-ai">
                      <span className="dot-pill-dot" />
                      {item.status}
                    </span>
                  </div>
                  <p className="muted small" style={{ margin: 0 }}>{item.desc}</p>
                </div>
              ))}
            </div>
          </aside>
        </div>
      )}

      {/* Connect Coding Apps Modal */}
      {showAppsModal && (
        <div className="modal-backdrop" onClick={() => !savingApps && setShowAppsModal(false)}>
          <form
            className="modal card"
            style={{ maxWidth: 500 }}
            onSubmit={onSaveApps}
            onClick={(e) => e.stopPropagation()}
          >
            <h2>Connect Coding Apps</h2>
            <p className="muted">
              Add your usernames or profile URLs so admins and reviewers can verify work directly. Leave any field blank to unlink it.
            </p>

            {CODING_PLATFORMS.map((platform) => (
              <div key={platform.key} className="field">
                <label htmlFor={`app-${platform.key}`}>{platform.label}</label>
                <input
                  id={`app-${platform.key}`}
                  type="text"
                  placeholder={platform.placeholder}
                  value={appsForm[platform.key]}
                  onChange={(e) =>
                    setAppsForm((prev) => ({ ...prev, [platform.key]: e.target.value }))
                  }
                  disabled={savingApps}
                />
              </div>
            ))}

            <div className="modal-actions">
              <button className="btn" type="submit" disabled={savingApps}>
                {savingApps ? "Saving..." : "Save Apps"}
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                disabled={savingApps}
                onClick={() => setAppsForm(EMPTY_APPS)}
              >
                Clear All
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                disabled={savingApps}
                onClick={() => setShowAppsModal(false)}
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
