import { useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { useAuth } from "../context/authContext.js";
import { getErrorMessage } from "../api/client.js";
import AuthShell from "../components/AuthShell.jsx";

export default function Login() {
  const { user, login } = useAuth();
  const [form, setForm] = useState({ email: "", password: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [forgotHint, setForgotHint] = useState(false);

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

  // Already logged in? Send them straight into the workspace dashboard.
  if (user) return <Navigate to="/dashboard" replace />;

  return (
    <AuthShell>
      <form className="auth-form-inner" onSubmit={onSubmit}>
        <h2 className="auth-heading">Welcome back</h2>
        <p className="auth-subheading">Log in to your TeamOS workspace.</p>

        {error && <div className="error" role="alert">{error}</div>}

        <div className="field">
          <label htmlFor="email">Email</label>
          <input
            id="email"
            name="email"
            type="email"
            required
            autoComplete="email"
            placeholder="name@company.com"
            value={form.email}
            onChange={onChange}
          />
        </div>

        <div className="field">
          <div className="auth-label-row">
            <label htmlFor="password">Password</label>
            <button
              type="button"
              className="auth-text-btn"
              onClick={() => setForgotHint((prev) => !prev)}
            >
              Forgot password?
            </button>
          </div>
          <div className="auth-input-wrap">
            <input
              id="password"
              name="password"
              type={showPassword ? "text" : "password"}
              required
              autoComplete="current-password"
              placeholder="Enter your password"
              value={form.password}
              onChange={onChange}
            />
            <button
              type="button"
              className="auth-eye-btn"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              title={showPassword ? "Hide password" : "Show password"}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                {showPassword ? (
                  <>
                    <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                    <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                    <line x1="1" y1="1" x2="23" y2="23" />
                  </>
                ) : (
                  <>
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                    <circle cx="12" cy="12" r="3" />
                  </>
                )}
              </svg>
            </button>
          </div>
          {forgotHint && (
            <p className="auth-helper-note">
              Contact your workspace Admin to reset your password or send a fresh invite.
            </p>
          )}
        </div>

        <button className="btn-auth-primary" type="submit" disabled={busy}>
          {busy ? "Logging in..." : "Log in"}
        </button>

        <p className="auth-switch-note">
          New here? <Link to="/register">Create a free account</Link>
        </p>
      </form>
    </AuthShell>
  );
}
