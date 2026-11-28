import { useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { useAuth } from "../context/authContext.js";
import { getErrorMessage } from "../api/client.js";

export default function Login() {
  const { user, login } = useAuth();
  const [form, setForm] = useState({ email: "", password: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  // One handler for both inputs: the input's name ("email" / "password") tells us which one changed.
  const onChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const onSubmit = async (e) => {
    e.preventDefault(); // stop the browser from reloading the page
    setError("");
    setBusy(true);
    try {
      await login(form.email, form.password);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  // Already logged in? There is no reason to show the login page.
  if (user) return <Navigate to="/" replace />;

  return (
    <div className="auth-page">
      <form className="card" onSubmit={onSubmit}>
        <h1>Log in</h1>
        <p className="muted">AI Operating System for Teams</p>

        {error && <div className="error" role="alert">{error}</div>}

        <div className="field">
          <label htmlFor="email">Email</label>
          <input id="email" name="email" type="email" required autoComplete="email"
                 value={form.email} onChange={onChange} />
        </div>
        <div className="field">
          <label htmlFor="password">Password</label>
          <input id="password" name="password" type="password" required autoComplete="current-password"
                 value={form.password} onChange={onChange} />
        </div>

        <button className="btn" type="submit" disabled={busy}>
          {busy ? "Logging in..." : "Log in"}
        </button>
        <p className="muted small">
          Don&apos;t have an account? <Link to="/register">Create one</Link>
        </p>
      </form>
    </div>
  );
}
