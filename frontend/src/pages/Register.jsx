import { useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../context/authContext.js";
import { getErrorMessage } from "../api/client.js";
import AuthShell from "../components/AuthShell.jsx";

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
  const [showPassword, setShowPassword] = useState(false);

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
    const nextUrl = inviteParam ? `/dashboard?invite=${encodeURIComponent(inviteParam)}` : "/dashboard";
    return <Navigate to={nextUrl} replace />;
  }

  return (
    <AuthShell>
      <form className="auth-form-inner" onSubmit={onSubmit}>
        <h2 className="auth-heading">Create account</h2>
        <p className="auth-subheading">
          Were you invited to a team? Register with the invited email and invite code your admin sent you to join automatically.
        </p>

        {error && <div className="error" role="alert">{error}</div>}

        <div className="field">
          <label htmlFor="name">Full name</label>
          <input
            id="name"
            name="name"
            type="text"
            required
            autoComplete="name"
            placeholder="Alex Morgan"
            value={form.name}
            onChange={onChange}
          />
        </div>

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
          <label htmlFor="password">Password</label>
          <div className="auth-input-wrap">
            <input
              id="password"
              name="password"
              type={showPassword ? "text" : "password"}
              required
              autoComplete="new-password"
              placeholder="At least 6 characters"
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
        </div>

        <div className="field">
          <label htmlFor="inviteCode">Invite code (optional)</label>
          <input
            id="inviteCode"
            name="inviteCode"
            type="text"
            autoComplete="off"
            placeholder="Paste invite code"
            value={form.inviteCode}
            onChange={onChange}
          />
        </div>

        <button className="btn-auth-primary" type="submit" disabled={busy}>
          {busy ? "Creating account..." : "Create account"}
        </button>

        <p className="auth-switch-note">
          Already have an account? <Link to="/login">Log in</Link>
        </p>
      </form>
    </AuthShell>
  );
}
