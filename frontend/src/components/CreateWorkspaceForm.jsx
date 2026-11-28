import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/authContext.js";
import { getErrorMessage } from "../api/client.js";
import { createWorkspace } from "../api/workspaces.js";

// Shown to a user who does not belong to any workspace yet.
export default function CreateWorkspaceForm() {
  const { refreshUser } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const onSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await createWorkspace(name.trim());
      await refreshUser(); // the backend made this user an admin: fetch the new role and workspace
      navigate("/team");
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="card narrow" onSubmit={onSubmit}>
      <h2>Create your workspace</h2>
      <p className="muted">
        A workspace is your company&apos;s private space. You become its admin and can then invite your team.
      </p>

      {error && <div className="error" role="alert">{error}</div>}

      <div className="field">
        <label htmlFor="workspace-name">Workspace name</label>
        <input id="workspace-name" type="text" required placeholder="e.g. Acme Technologies"
               value={name} onChange={(e) => setName(e.target.value)} />
      </div>

      <button className="btn" type="submit" disabled={busy}>
        {busy ? "Creating..." : "Create workspace"}
      </button>
    </form>
  );
}
