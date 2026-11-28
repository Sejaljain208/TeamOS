import { useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../context/authContext.js";
import { getErrorMessage } from "../api/client.js";

export default function Register() {
  const { user, register } = useAuth();
  // An invite link looks like /register?email=...&invite=CODE and pre-fills these two fields.
  const [params] = useSearchParams();
  const [form, setForm] = useState({
    name: "",
    email: params.get("email") || "",
    password: "",
    inviteCode: params.get("invite") || "",
  });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const onChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const onSubmit = async (e) => {
    e.preventDefault();
    setError("");

    // The backend validates this too, but telling the user right away saves a round trip.
    if (form.password.length < 6) {
      setError("Password must be at least 6 characters long");
      return;
    }

    setBusy(true);
    try {
      await register(form.name, form.email, form.password, form.inviteCode.trim());
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (user) {
    const inviteParam = params.get("invite");
    const nextUrl = inviteParam ? `/?invite=${encodeURIComponent(inviteParam)}` : "/";
    return <Navigate to={nextUrl} replace />;
  }

  return (
    <div className="auth-page">
      <form className="card" onSubmit={onSubmit}>
        <h1>Create account</h1>
        <p className="muted">
          Were you invited to a team? Register with the invited email address and the invite code your admin
          sent you, and you will join automatically.
        </p>

        {error && <div className="error" role="alert">{error}</div>}

        <div className="field">
          <label htmlFor="name">Full name</label>
          <input id="name" name="name" type="text" required autoComplete="name"
                 value={form.name} onChange={onChange} />
        </div>
        <div className="field">
          <label htmlFor="email">Email</label>
          <input id="email" name="email" type="email" required autoComplete="email"
                 value={form.email} onChange={onChange} />
        </div>
        <div className="field">
          <label htmlFor="password">Password</label>
          <input id="password" name="password" type="password" required autoComplete="new-password"
                 value={form.password} onChange={onChange} />
        </div>

        <div className="field">
          <label htmlFor="inviteCode">Invite code (optional)</label>
          <input id="inviteCode" name="inviteCode" type="text" autoComplete="off"
                 value={form.inviteCode} onChange={onChange} />
        </div>

        <button className="btn" type="submit" disabled={busy}>
          {busy ? "Creating account..." : "Create account"}
        </button>
        <p className="muted small">
          Already have an account? <Link to="/login">Log in</Link>
        </p>
      </form>
    </div>
  );
}
