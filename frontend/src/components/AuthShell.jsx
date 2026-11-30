/* Split-screen layout shared by Login and Register pages. */
export default function AuthShell({ children }) {
  return (
    <div className="auth-split-shell">
      <section className="auth-hero" aria-label="TeamOS overview">
        <span className="auth-orb-tr" aria-hidden="true" />
        <span className="auth-orb-bl" aria-hidden="true" />
        <span className="auth-dot-br" aria-hidden="true" />

        <div className="auth-brand-row">
          <svg
            width="28"
            height="28"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
          >
            <path d="M12 2L21 7L12 12L3 7L12 2Z" fill="#F9691E" />
            <path
              d="M3 12L12 17L21 12"
              stroke="#1B1C1A"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M3 16.5L12 21.5L21 16.5"
              stroke="#8D7166"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span className="auth-brand-text">
            Team<span>OS</span>
          </span>
          <span className="sidebar-version-pill">v2.4 [AI]</span>
        </div>

        <div className="auth-hero-copy">
          <div className="mono-label mono-label-accent">
            REAL INFRASTRUCTURE • INTELLIGENT AGENTS • PROVABLE STATE
          </div>
          <h1>
            AI that works inside your <em>engineering pipeline.</em>
          </h1>
          <p className="auth-hero-sub">
            Deterministic task graphs, continuous downstream risk surveillance, and calibrated human-in-the-loop approvals across multi-agent workspace pipelines.
          </p>
          <div className="auth-hero-pills">
            <span>Scalable</span>
            <span>Deterministic</span>
            <span>Human-in-the-Loop</span>
          </div>
        </div>

        <p className="auth-copyright">TEAMOS FOUNDATION // DISTRIBUTED ARCHITECTURAL INFRASTRUCTURE</p>
      </section>

      <main className="auth-form-pane">
        <div className="auth-form-box">{children}</div>
      </main>
    </div>
  );
}
