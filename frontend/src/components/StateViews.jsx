/* Shared skeleton shimmer loaders and friendly Clear-Sky empty states. */

export function SkeletonLoader({ variant = "cards" }) {
  if (variant === "board") {
    return (
      <div className="skeleton-board" aria-busy="true" aria-label="Loading board">
        {[0, 1, 2, 3].map((col) => (
          <div key={col} className="skeleton-col">
            <div className="skeleton-line skeleton-shimmer" style={{ width: "55%", height: 22 }} />
            <div className="skeleton-card skeleton-shimmer" />
            <div className="skeleton-card skeleton-shimmer" style={{ height: 96 }} />
          </div>
        ))}
      </div>
    );
  }

  if (variant === "table") {
    return (
      <div className="card" aria-busy="true" aria-label="Loading table">
        <div className="skeleton-line skeleton-shimmer" style={{ width: "36%", height: 18, marginBottom: 16 }} />
        {[0, 1, 2, 3, 4].map((row) => (
          <div key={row} className="skeleton-line skeleton-shimmer" style={{ width: "100%", height: 38, marginBottom: 10 }} />
        ))}
      </div>
    );
  }

  if (variant === "chat") {
    return (
      <div className="skeleton-chat" aria-busy="true" aria-label="Loading messages">
        <div className="skeleton-bubble skeleton-shimmer" style={{ width: "58%" }} />
        <div className="skeleton-bubble skeleton-shimmer" style={{ width: "46%", alignSelf: "flex-end" }} />
        <div className="skeleton-bubble skeleton-shimmer" style={{ width: "64%" }} />
      </div>
    );
  }

  return (
    <div className="skeleton-grid" aria-busy="true" aria-label="Loading content">
      {[0, 1, 2].map((i) => (
        <div key={i} className="card">
          <div className="skeleton-line skeleton-shimmer" style={{ width: "60%", height: 18, marginBottom: 12 }} />
          <div className="skeleton-line skeleton-shimmer" style={{ width: "90%", height: 13, marginBottom: 8 }} />
          <div className="skeleton-line skeleton-shimmer" style={{ width: "45%", height: 13 }} />
        </div>
      ))}
    </div>
  );
}

export function EmptyState({ message, action = null }) {
  return (
    <div className="empty-state-box" role="status">
      <div className="sky-cloud-art" aria-hidden="true">
        <span className="sky-sun-disc" />
        <span className="sky-cloud-shape" />
      </div>
      <p className="empty-state-msg">{message}</p>
      {action && <div className="empty-state-action">{action}</div>}
    </div>
  );
}
