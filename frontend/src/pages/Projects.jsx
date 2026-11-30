import { useCallback, useEffect, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../context/authContext.js";
import { getErrorMessage } from "../api/client.js";
import {
  createProject,
  createProjectFromTemplate,
  deleteProject,
  listProjects,
  listTemplates,
} from "../api/projects.js";
import { getMyWorkspace } from "../api/workspaces.js";
import { EmptyState, SkeletonLoader } from "../components/StateViews.jsx";

const todayIso = () => new Date().toISOString().slice(0, 10);

const addDaysIso = (isoDate, days) => {
  const base = new Date(`${isoDate}T00:00:00.000Z`);
  if (Number.isNaN(base.getTime())) return "";
  base.setUTCDate(base.getUTCDate() + days);
  return base.toISOString().slice(0, 10);
};

const buildInitialOverrides = (tpl, startDate) => {
  const overrides = {};
  for (const pt of tpl.previewTasks || []) {
    const key = pt.key || pt.title;
    overrides[key] = {
      assignee: "",
      dueDate: addDaysIso(startDate, pt.offsetDays || 0),
    };
  }
  return overrides;
};

export default function Projects() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const isAdmin = user.role === "admin";

  const [projects, setProjects] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [form, setForm] = useState({ name: "", description: "" });
  const [creating, setCreating] = useState(false);

  // Template modal state
  const [selectedTpl, setSelectedTpl] = useState(null);
  const [tplName, setTplName] = useState("");
  const [tplStart, setTplStart] = useState(todayIso());
  const [tplDefaultAssignee, setTplDefaultAssignee] = useState("");
  const [tplOverrides, setTplOverrides] = useState({});
  const [applyingTpl, setApplyingTpl] = useState(false);

  // Delete confirmation modal state
  const [deletingProject, setDeletingProject] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [projList, tplList, wsData] = await Promise.all([
        listProjects(),
        listTemplates().catch(() => []),
        getMyWorkspace().catch(() => ({ members: [] })),
      ]);
      setProjects(projList);
      setTemplates(tplList);
      setMembers(wsData?.members || []);
      setError("");
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!user.workspace) return;
    loadData();
  }, [user.workspace, loadData]);

  const onCreate = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    setError("");
    setNotice("");
    setCreating(true);
    try {
      const created = await createProject(form.name.trim(), form.description.trim());
      setNotice(`Project "${created.name}" created.`);
      setForm({ name: "", description: "" });
      await loadData();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setCreating(false);
    }
  };

  const openTemplateModal = (tpl) => {
    const start = todayIso();
    setSelectedTpl(tpl);
    setTplName(tpl.name);
    setTplStart(start);
    setTplDefaultAssignee("");
    setTplOverrides(buildInitialOverrides(tpl, start));
    setError("");
  };

  const onTplStartChange = (nextStart) => {
    setTplStart(nextStart);
    if (!selectedTpl) return;
    setTplOverrides((prev) => {
      const next = { ...prev };
      for (const pt of selectedTpl.previewTasks || []) {
        const key = pt.key || pt.title;
        next[key] = {
          ...(next[key] || { assignee: tplDefaultAssignee }),
          dueDate: addDaysIso(nextStart, pt.offsetDays || 0),
        };
      }
      return next;
    });
  };

  const onDefaultAssigneeChange = (memberId) => {
    setTplDefaultAssignee(memberId);
    if (!selectedTpl) return;
    setTplOverrides((prev) => {
      const next = { ...prev };
      for (const pt of selectedTpl.previewTasks || []) {
        const key = pt.key || pt.title;
        next[key] = {
          ...(next[key] || {}),
          assignee: memberId,
        };
      }
      return next;
    });
  };

  const updateTaskOverride = (key, field, value) => {
    setTplOverrides((prev) => ({
      ...prev,
      [key]: {
        ...(prev[key] || {}),
        [field]: value,
      },
    }));
  };

  const onApplyTemplate = async (e) => {
    e.preventDefault();
    if (!selectedTpl) return;
    setError("");
    setApplyingTpl(true);
    try {
      const { project } = await createProjectFromTemplate({
        templateId: selectedTpl.id,
        name: tplName.trim() || selectedTpl.name,
        startDate: tplStart,
        defaultAssignee: tplDefaultAssignee || null,
        taskOverrides: tplOverrides,
      });
      setSelectedTpl(null);
      navigate(`/projects/${project._id}`);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setApplyingTpl(false);
    }
  };

  const onConfirmDelete = async () => {
    if (!deletingProject) return;
    setError("");
    setNotice("");
    setDeleting(true);
    try {
      const res = await deleteProject(deletingProject._id);
      setNotice(`${res.message} (${res.deletedTasks} task(s) removed).`);
      setDeletingProject(null);
      await loadData();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  if (!user.workspace) return <Navigate to="/dashboard" replace />;
  if (loading) return <SkeletonLoader variant="cards" />;

  return (
    <>
      <div className="stitch-page-head">
        <div>
          <div className="stitch-page-head-meta">
            <span className="mono-label mono-label-accent">02 // PROJECTS &amp; TEMPLATES</span>
            <span className="stitch-live-pill">
              <span className="stitch-pulse-dot" />
              {projects.length} ACTIVE WORKSTREAMS
            </span>
          </div>
          <h1>Projects &amp; Boards</h1>
          <p className="stitch-page-head-sub">
            Launch a pre-wired Smart Template in one click, or create a custom project and open its Task Board.
          </p>
        </div>
      </div>

      {notice && (
        <div className="success" role="status">
          <span>{notice}</span>
          <button type="button" className="banner-dismiss-btn" aria-label="Dismiss notice" onClick={() => setNotice("")}>×</button>
        </div>
      )}
      {error && (
        <div className="error" role="alert">
          <span>{error}</span>
          <button type="button" className="banner-dismiss-btn" aria-label="Dismiss error" onClick={() => setError("")}>×</button>
        </div>
      )}

      <div className="section-head" style={{ marginTop: 4 }}>
        <h2>Your Projects ({projects.length})</h2>
      </div>

      {projects.length === 0 ? (
        <div className="card">
          <EmptyState
            message={
              isAdmin
                ? "No projects yet. Pick a template or create a custom project below."
                : "No projects yet. Ask your admin to create a project."
            }
          />
        </div>
      ) : (
        <div className="project-grid">
          {projects.map((p) => (
            <div key={p._id} className="card project-card">
              <Link to={`/projects/${p._id}`} className="project-card-link">
                <h2>{p.name}</h2>
                <p className="muted" style={{ marginBottom: 14 }}>
                  {p.description || "No description provided."}
                </p>
              </Link>
              <div className="project-card-actions">
                <Link to={`/projects/${p._id}`} className="pill" style={{ textDecoration: "none" }}>
                  Open Task Board &rarr;
                </Link>
                {isAdmin && (
                  <button
                    type="button"
                    className="btn-sm btn-danger"
                    style={{ border: 0, color: "#fff" }}
                    onClick={() => setDeletingProject(p)}
                  >
                    Delete
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Smart Project Templates (Admin) */}
      {isAdmin && templates.length > 0 && (
        <div className="card">
          <div className="section-head" style={{ marginTop: 0 }}>
            <h2>Smart Project Templates (1-Click Setup)</h2>
            <span className="muted-inline">Pre-wired dependencies &amp; acceptance criteria</span>
          </div>
          <div className="template-grid">
            {templates.map((tpl) => (
              <div key={tpl.id} className="template-card">
                <div className="health-head">
                  <strong>{tpl.name}</strong>
                  <span className="pill">{tpl.category}</span>
                </div>
                <p className="muted small" style={{ marginTop: 6, marginBottom: 10 }}>
                  {tpl.description}
                </p>
                <div className="health-pills" style={{ marginBottom: 10 }}>
                  <span className="pill">{tpl.taskCount} Tasks</span>
                  <span className="pill">{tpl.dependencyCount} Dependencies</span>
                </div>
                <ol className="tpl-preview">
                  {tpl.previewTasks.map((pt, idx) => (
                    <li key={idx}>
                      {pt.title} <span className="muted-inline">(+{pt.offsetDays}d)</span>
                    </li>
                  ))}
                </ol>
                <button
                  type="button"
                  className="btn"
                  style={{ marginTop: 10, padding: "8px 12px", fontSize: "0.9rem" }}
                  onClick={() => openTemplateModal(tpl)}
                >
                  Use Template
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {isAdmin && (
        <form className="card" onSubmit={onCreate}>
          <h2>New custom project</h2>
          <div className="project-create-form">
            <div className="field">
              <label htmlFor="proj-name">Project name</label>
              <input
                id="proj-name"
                type="text"
                required
                placeholder="e.g. Q4 Mobile Launch"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="proj-desc">Description</label>
              <input
                id="proj-desc"
                type="text"
                placeholder="Short summary (optional)"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
            </div>
            <button className="btn" type="submit" disabled={creating}>
              {creating ? "Creating..." : "Create project"}
            </button>
          </div>
        </form>
      )}

      {/* Template Launch Modal */}
      {selectedTpl && (
        <div className="modal-backdrop" onClick={() => setSelectedTpl(null)}>
          <form
            className="modal card"
            style={{ maxWidth: 680, maxHeight: "90vh", overflowY: "auto" }}
            onSubmit={onApplyTemplate}
            onClick={(e) => e.stopPropagation()}
          >
            <h2>Launch Template: {selectedTpl.name}</h2>
            <p className="muted">
              Generates {selectedTpl.taskCount} tasks with {selectedTpl.dependencyCount} pre-wired dependency
              edges and acceptance criteria. Assign members and adjust due dates below before creating.
            </p>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="tpl-proj-name">Project Name</label>
                <input
                  id="tpl-proj-name"
                  type="text"
                  required
                  value={tplName}
                  onChange={(e) => setTplName(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="tpl-start-date">Sprint / Project Start Date</label>
                <input
                  id="tpl-start-date"
                  type="date"
                  required
                  value={tplStart}
                  onChange={(e) => onTplStartChange(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="tpl-default-assignee">Assign All Tasks To (optional)</label>
                <select
                  id="tpl-default-assignee"
                  value={tplDefaultAssignee}
                  onChange={(e) => onDefaultAssigneeChange(e.target.value)}
                >
                  <option value="">Unassigned</option>
                  {members.map((m) => (
                    <option key={m._id} value={m._id}>
                      {m.name} ({m.role})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {selectedTpl.previewTasks?.length > 0 && (
              <div className="table-wrap" style={{ marginTop: 8, marginBottom: 12 }}>
                <table className="table">
                  <thead>
                    <tr>
                      <th>Task</th>
                      <th>Assignee</th>
                      <th>Due Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedTpl.previewTasks.map((pt, idx) => {
                      const key = pt.key || pt.title;
                      const ov = tplOverrides[key] || { assignee: "", dueDate: "" };
                      return (
                        <tr key={key || idx}>
                          <td><strong>{pt.title}</strong></td>
                          <td>
                            <select
                              aria-label={`Assignee for ${pt.title}`}
                              value={ov.assignee || ""}
                              onChange={(e) => updateTaskOverride(key, "assignee", e.target.value)}
                            >
                              <option value="">Unassigned</option>
                              {members.map((m) => (
                                <option key={m._id} value={m._id}>
                                  {m.name} ({m.role})
                                </option>
                              ))}
                            </select>
                          </td>
                          <td>
                            <input
                              aria-label={`Due date for ${pt.title}`}
                              type="date"
                              value={ov.dueDate || ""}
                              onChange={(e) => updateTaskOverride(key, "dueDate", e.target.value)}
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            <div className="modal-actions">
              <button className="btn" type="submit" disabled={applyingTpl}>
                {applyingTpl ? "Generating..." : "Create & Open Board"}
              </button>
              <button className="btn btn-ghost" type="button" onClick={() => setSelectedTpl(null)}>
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Project Confirmation Modal */}
      {deletingProject && (
        <div className="modal-backdrop" onClick={() => !deleting && setDeletingProject(null)}>
          <div className="modal card" onClick={(e) => e.stopPropagation()}>
            <h2>Delete Project: {deletingProject.name}</h2>
            <p className="muted">
              This will permanently delete <strong>{deletingProject.name}</strong> and all of its tasks. This action cannot be undone.
            </p>
            <div className="modal-actions">
              <button
                type="button"
                className="btn btn-danger"
                disabled={deleting}
                onClick={onConfirmDelete}
              >
                {deleting ? "Deleting..." : "Delete Project"}
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                disabled={deleting}
                onClick={() => setDeletingProject(null)}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
