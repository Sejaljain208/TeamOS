import { useMemo, useState } from "react";

const STATUS_META = {
  todo: { label: "To Do", color: "#8D7166" },
  in_progress: { label: "In Progress", color: "#F9691E" },
  in_review: { label: "In Review", color: "#755935" },
  done: { label: "Done", color: "#10B981" },
};

const formatShortDate = (d) =>
  d ? new Date(d).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : "No date";

// Client-side BFS matching backend graphService.js for instant visual impact preview
const computeDownstream = (startId, tasks) => {
  const dependents = new Map();
  for (const t of tasks) {
    for (const dep of t.dependsOn || []) {
      const depId = String(dep._id || dep);
      if (!dependents.has(depId)) dependents.set(depId, []);
      dependents.get(depId).push(String(t._id));
    }
  }
  const seen = new Set();
  const queue = [String(startId)];
  while (queue.length) {
    const cur = queue.shift();
    for (const nxt of dependents.get(cur) || []) {
      if (!seen.has(nxt)) {
        seen.add(nxt);
        queue.push(nxt);
      }
    }
  }
  seen.delete(String(startId));
  return seen;
};

export default function DependencyGraph({ tasks, onSelectDelay }) {
  const [selectedId, setSelectedId] = useState(null);

  const { nodes, edges, width, height } = useMemo(() => {
    if (!tasks.length) return { nodes: [], edges: [], width: 600, height: 220 };

    const byId = new Map(tasks.map((t) => [String(t._id), t]));
    const levelMemo = new Map();

    const getLevel = (id, visiting = new Set()) => {
      if (levelMemo.has(id)) return levelMemo.get(id);
      if (visiting.has(id)) return 0; // cycle guard
      visiting.add(id);
      const t = byId.get(id);
      const deps = (t?.dependsOn || []).map((d) => String(d._id || d)).filter((d) => byId.has(d));
      const lvl = deps.length === 0 ? 0 : 1 + Math.max(...deps.map((d) => getLevel(d, new Set(visiting))));
      levelMemo.set(id, lvl);
      return lvl;
    };

    const columns = new Map();
    for (const t of tasks) {
      const id = String(t._id);
      const lvl = getLevel(id);
      if (!columns.has(lvl)) columns.set(lvl, []);
      columns.get(lvl).push(t);
    }

    const NODE_W = 220;
    const NODE_H = 88;
    const GAP_X = 76;
    const GAP_Y = 26;
    const PAD = 28;

    const maxLevel = Math.max(0, ...columns.keys());
    const maxRows = Math.max(1, ...Array.from(columns.values()).map((c) => c.length));

    const posMap = new Map();
    const builtNodes = [];

    for (let lvl = 0; lvl <= maxLevel; lvl++) {
      const colTasks = columns.get(lvl) || [];
      colTasks.forEach((t, rowIdx) => {
        const x = PAD + lvl * (NODE_W + GAP_X);
        const y = PAD + rowIdx * (NODE_H + GAP_Y);
        const id = String(t._id);
        posMap.set(id, { x, y, w: NODE_W, h: NODE_H });
        builtNodes.push({ id, task: t, x, y, w: NODE_W, h: NODE_H });
      });
    }

    const builtEdges = [];
    for (const t of tasks) {
      const toId = String(t._id);
      const toPos = posMap.get(toId);
      for (const dep of t.dependsOn || []) {
        const fromId = String(dep._id || dep);
        const fromPos = posMap.get(fromId);
        if (fromPos && toPos) {
          builtEdges.push({
            id: `${fromId}->${toId}`,
            fromId,
            toId,
            x1: fromPos.x + fromPos.w,
            y1: fromPos.y + fromPos.h / 2,
            x2: toPos.x,
            y2: toPos.y + toPos.h / 2,
          });
        }
      }
    }

    return {
      nodes: builtNodes,
      edges: builtEdges,
      width: Math.max(640, PAD * 2 + (maxLevel + 1) * NODE_W + maxLevel * GAP_X),
      height: Math.max(240, PAD * 2 + maxRows * NODE_H + (maxRows - 1) * GAP_Y),
    };
  }, [tasks]);

  const downstreamSet = useMemo(() => {
    if (!selectedId) return new Set();
    return computeDownstream(selectedId, tasks);
  }, [selectedId, tasks]);

  const selectedTask = tasks.find((t) => String(t._id) === selectedId) || null;

  if (!tasks.length) {
    return (
      <div className="card">
        <p className="muted" style={{ marginBottom: 0 }}>
          No tasks yet. Create tasks with dependencies to see the live project graph.
        </p>
      </div>
    );
  }

  return (
    <div className="card graph-card">
      <div className="graph-toolbar">
        <div>
          <h2 style={{ marginBottom: 4 }}>Interactive Dependency Graph</h2>
          <p className="muted small" style={{ margin: 0 }}>
            Click any task node to trace its downstream ripple impact via BFS.
          </p>
        </div>
        <div className="graph-legend">
          {Object.entries(STATUS_META).map(([k, v]) => (
            <span key={k} className="legend-item">
              <span className="legend-dot" style={{ background: v.color }} />
              {v.label}
            </span>
          ))}
        </div>
      </div>

      {selectedTask && (
        <div className="graph-impact-bar">
          <div>
            <strong>Selected:</strong> {selectedTask.title}{" "}
            <span className="pill pill-warn" style={{ marginLeft: 8 }}>
              {downstreamSet.size} downstream task(s) at risk if delayed
            </span>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            {selectedTask.status !== "done" && onSelectDelay && (
              <button
                type="button"
                className="btn-sm btn-warn-sm"
                onClick={() => onSelectDelay(selectedTask)}
              >
                Report Delay on This Task
              </button>
            )}
            <button type="button" className="btn-sm" onClick={() => setSelectedId(null)}>
              Clear Selection
            </button>
          </div>
        </div>
      )}

      <div className="graph-scroll">
        <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="xMinYMin meet" className="dep-svg graph-svg-fit" role="img" aria-label="Task dependency graph">
          <defs>
            <marker id="arrow-normal" markerWidth="8" markerHeight="8" refX="7" refY="3.5" orient="auto">
              <polygon points="0 0, 8 3.5, 0 7" fill="var(--faint)" />
            </marker>
            <marker id="arrow-impact" markerWidth="8" markerHeight="8" refX="7" refY="3.5" orient="auto">
              <polygon points="0 0, 8 3.5, 0 7" fill="#F9691E" />
            </marker>
          </defs>

          {/* Curved dependency edges */}
          {edges.map((e) => {
            const isImpact =
              selectedId &&
              (e.fromId === selectedId || downstreamSet.has(e.fromId)) &&
              downstreamSet.has(e.toId);
            const midX = (e.x1 + e.x2) / 2;
            const d = `M ${e.x1} ${e.y1} C ${midX} ${e.y1}, ${midX} ${e.y2}, ${e.x2 - 4} ${e.y2}`;
            return (
              <path
                key={e.id}
                d={d}
                fill="none"
                stroke={isImpact ? "#F9691E" : "var(--faint)"}
                strokeWidth={isImpact ? 3 : 1.75}
                strokeOpacity={selectedId && !isImpact ? 0.25 : 0.85}
                markerEnd={isImpact ? "url(#arrow-impact)" : "url(#arrow-normal)"}
              />
            );
          })}

          {/* Task nodes */}
          {nodes.map(({ id, task, x, y, w, h }) => {
            const meta = STATUS_META[task.status] || STATUS_META.todo;
            const isSelected = id === selectedId;
            const isDownstream = downstreamSet.has(id);
            const dimmed = selectedId && !isSelected && !isDownstream;

            let stroke = "var(--border)";
            if (isSelected) stroke = "#BA1A1A";
            else if (isDownstream) stroke = "#F9691E";

            return (
              <g
                key={id}
                transform={`translate(${x}, ${y})`}
                onClick={() => setSelectedId(isSelected ? null : id)}
                style={{ cursor: "pointer", opacity: dimmed ? 0.35 : 1 }}
              >
                <rect
                  width={w}
                  height={h}
                  rx={12}
                  fill="var(--surface)"
                  stroke={stroke}
                  strokeWidth={isSelected || isDownstream ? 2.5 : 1.25}
                />
                <rect width={6} height={h} rx={3} fill={meta.color} />
                <text x={16} y={26} fill="var(--text)" fontSize="13" fontWeight="600">
                  {task.title.length > 24 ? `${task.title.slice(0, 23)}…` : task.title}
                </text>
                <text x={16} y={48} fill="var(--muted)" fontSize="11.5">
                  {task.assignee ? task.assignee.name : "Unassigned"} · {formatShortDate(task.dueDate)}
                </text>
                <text x={16} y={70} fill={meta.color} fontSize="11" fontWeight="600">
                  {isSelected ? "● ORIGIN (DELAYED)" : isDownstream ? "▲ AT RISK (DOWNSTREAM)" : `● ${meta.label}`}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
