import { useCallback, useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "../context/authContext.js";
import { getErrorMessage } from "../api/client.js";
import { getMyWorkspace, inviteMember, updateMemberRole } from "../api/workspaces.js";

const buildInviteLink = (email, code) =>
  `${window.location.origin}/register?email=${encodeURIComponent(email)}&invite=${encodeURIComponent(code)}`;

export default function Team() {
  const { user } = useAuth();
  const isAdmin = user.role === "admin";

  const [team, setTeam] = useState(null); // { workspace, members, pendingInvites }
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [invite, setInvite] = useState({ email: "", role: "member" });
  const [inviting, setInviting] = useState(false);

  const loadTeam = useCallback(async () => {
    try {
      setTeam(await getMyWorkspace());
      setError("");
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }, []);

  // Load the team when the page opens.
  // "cancelled" stops an old request from updating the screen after the user has left the page.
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
      await loadTeam(); // refresh the lists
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
      // Update the screen immediately so the dropdown does not flicker back to the old role,
      // then reload from the server to make sure we show the real data.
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

  // No workspace -> nothing to show here, go back to the dashboard.
  if (!user.workspace) return <Navigate to="/" replace />;
  if (!team && !error) return <p className="center-note">Loading team...</p>;

  return (
    <>
      <h1>{team ? team.workspace.name : "Team"}</h1>
      {team && <p className="muted">{team.members.length} member(s)</p>}

      {notice && <div className="success" role="status">{notice}</div>}
      {error && <div className="error" role="alert">{error}</div>}

      {/* Only admins can invite people */}
      {isAdmin && (
        <form className="card" onSubmit={onInvite}>
          <h2>Invite a teammate</h2>
          <div className="inline-form">
            <div className="field">
              <label htmlFor="invite-email">Email address</label>
              <input id="invite-email" type="email" required placeholder="name@company.com"
                     value={invite.email}
                     onChange={(e) => setInvite({ ...invite, email: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="invite-role">Role</label>
              <select id="invite-role" value={invite.role}
                      onChange={(e) => setInvite({ ...invite, role: e.target.value })}>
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
        <>
          <div className="card">
            <h2>Members</h2>
            <table className="table">
              <thead>
                <tr><th>Name</th><th>Email</th><th>Role</th></tr>
              </thead>
              <tbody>
                {team.members.map((member) => (
                  <tr key={member._id}>
                    <td>
                      {member.name}
                      {member._id === user._id && <span className="you"> (you)</span>}
                    </td>
                    <td>{member.email}</td>
                    <td>
                      {/* Admins can change anyone's role, except another admin's */}
                      {isAdmin && member.role !== "admin" ? (
                        <select aria-label={`Role for ${member.name}`} value={member.role}
                                onChange={(e) => onRoleChange(member, e.target.value)}>
                          <option value="member">Member</option>
                          <option value="reviewer">Reviewer</option>
                        </select>
                      ) : (
                        <span className={`badge badge-${member.role}`}>{member.role}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="muted small">
              Admins manage the team and approve changes. Reviewers review completed work.
              Members work on the tasks assigned to them.
            </p>
          </div>

          {team.pendingInvites.length > 0 && (
            <div className="card">
              <h2>Pending invitations</h2>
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
        </>
      )}
    </>
  );
}
