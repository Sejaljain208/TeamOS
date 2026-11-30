import { useCallback, useEffect, useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../context/authContext.js";
import { getErrorMessage } from "../api/client.js";
import { deleteProject, getProject } from "../api/projects.js";
import { getMyWorkspace } from "../api/workspaces.js";
import { extractMeetingActions } from "../api/meetings.js";
import { buildGoogleCalendarUrl, exportProjectIcs } from "../utils/calendarExport.js";
import DependencyGraph from "../components/DependencyGraph.jsx";
import { SkeletonLoader } from "../components/StateViews.jsx";
import {
  createTask,
  listTasks,
  moveTaskStatus,
  reportDelay,
  reviewTask,
  toggleCriteria,
  updateTask,
} from "../api/tasks.js";

const COLUMNS = [
  { key: "todo", label: "To Do" },
  { key: "in_progress", label: "In Progress" },
  { key: "in_review", label: "In Review" },
  { key: "done", label: "Done" },
];

const formatDate = (d) =>
  d
    ? new Date(d).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })
    : "No due date";
const isTaskOverdue = (t) => Boolean(t.dueDate && t.status !== "done" && new Date(t.dueDate).getTime() < Date.now());
const getInitials = (name = "") =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p.charAt(0).toUpperCase())
    .join("") || "?";

export default function ProjectBoard() {
  const { id: projectId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const isStaff = user.role === "admin" || user.role === "reviewer";
  const isAdmin = user.role === "admin";

  const [project, setProject] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [savingCriteriaId, setSavingCriteriaId] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Create task form
  const [showCreate, setShowCreate] = useState(false);
  const [newTask, setNewTask] = useState({
    title: "",
    description: "",
    assignee: "",
    dueDate: "",
    dependsOn: [],
    criteriaText: "",
  });
  const [saving, setSaving] = useState(false);
  const [viewMode, setViewMode] = useState("board"); // "board" | "graph"
  const [boardSearch, setBoardSearch] = useState("");
  const [quickFilter, setQuickFilter] = useState("all"); // "all" | "mine" | "blocked" | "overdue"
  const [dragTaskId, setDragTaskId] = useState(null);
  const [dragOverCol, setDragOverCol] = useState(null);

  // Review modal state
  const [reviewingTask, setReviewingTask] = useState(null);
  const [reviewComment, setReviewComment] = useState("");

  // Delay modal state
  const [delayTask, setDelayTask] = useState(null);
  const [delayDays, setDelayDays] = useState(3);
  const [delayReason, setDelayReason] = useState("");

  // Edit task modal state (staff)
  const [editingTask, setEditingTask] = useState(null);
  const [editForm, setEditForm] = useState({
    title: "",
    description: "",
    assignee: "",
    dueDate: "",
    dependsOn: [],
    criteriaText: "",
  });
  const [savingEdit, setSavingEdit] = useState(false);

  // Delete project modal state (admin)
  const [confirmDeleteProject, setConfirmDeleteProject] = useState(false);
  const [deletingProject, setDeletingProject] = useState(false);

  // Meeting Transcription -> Actions modal state
  const [showMeetingModal, setShowMeetingModal] = useState(false);
  const [meetingAudio, setMeetingAudio] = useState(null);
  const [meetingTranscript, setMeetingTranscript] = useState("");
  const [extractingMeeting, setExtractingMeeting] = useState(false);
  const [meetingBanner, setMeetingBanner] = useState(null);

  const loadBoard = useCallback(async () => {
    try {
      const [proj, taskList, ws] = await Promise.all([
        getProject(projectId),
        listTasks({ project: projectId }),
        getMyWorkspace(),
      ]);
      setProject(proj);
      setTasks(taskList);
      setMembers(ws.members || []);
      setError("");
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    if (!user.workspace) return;
    loadBoard();
  }, [user.workspace, loadBoard]);

  const canTouch = (task) =>
    isStaff || (task.assignee && String(task.assignee._id || task.assignee) === String(user._id));

  const onCreateTask = async (e) => {
    e.preventDefault();
    if (!newTask.title.trim()) return;
    setError("");
    setNotice("");
    setSaving(true);
    try {
      const acceptanceCriteria = newTask.criteriaText
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean);

      await createTask({
        project: projectId,
        title: newTask.title.trim(),
        description: newTask.description.trim(),
        assignee: newTask.assignee || null,
        dueDate: newTask.dueDate || null,
        dependsOn: newTask.dependsOn,
        acceptanceCriteria,
      });
      setNotice(`Task "${newTask.title.trim()}" created.`);
      setNewTask({ title: "", description: "", assignee: "", dueDate: "", dependsOn: [], criteriaText: "" });
      setShowCreate(false);
      await loadBoard();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const toggleDepSelection = (taskId) => {
    setNewTask((prev) => ({
      ...prev,
      dependsOn: prev.dependsOn.includes(taskId)
        ? prev.dependsOn.filter((id) => id !== taskId)
        : [...prev.dependsOn, taskId],
    }));
  };

  const openEditModal = (task) => {
    setEditingTask(task);
    setEditForm({
      title: task.title || "",
      description: task.description || "",
      assignee: task.assignee?._id ? String(task.assignee._id) : "",
      dueDate: task.dueDate ? new Date(task.dueDate).toISOString().slice(0, 10) : "",
      dependsOn: (task.dependsOn || []).map((d) => String(d._id || d)),
      criteriaText: (task.acceptanceCriteria || []).map((c) => c.text).join("\n"),
    });
    setError("");
  };

  const toggleEditDepSelection = (taskId) => {
    setEditForm((prev) => ({
      ...prev,
      dependsOn: prev.dependsOn.includes(taskId)
        ? prev.dependsOn.filter((id) => id !== taskId)
        : [...prev.dependsOn, taskId],
    }));
  };

  const onSaveEditTask = async (e) => {
    e.preventDefault();
    if (!editingTask || !editForm.title.trim()) return;
    setError("");
    setNotice("");
    setSavingEdit(true);
    try {
      const acceptanceCriteria = editForm.criteriaText
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean);

      await updateTask(editingTask._id, {
        title: editForm.title.trim(),
        description: editForm.description.trim(),
        assignee: editForm.assignee || null,
        dueDate: editForm.dueDate || null,
        dependsOn: editForm.dependsOn,
        acceptanceCriteria,
      });
      setNotice(`Updated task "${editForm.title.trim()}".`);
      setEditingTask(null);
      await loadBoard();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSavingEdit(false);
    }
  };

  const onMoveStatus = async (task, status) => {
    setError("");
    setNotice("");
    try {
      await moveTaskStatus(task._id, status);
      setNotice(`Moved "${task.title}" to ${status.replace("_", " ")}.`);
      await loadBoard();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const onToggleCriteria = async (task, index, checked) => {
    setError("");
    setSavingCriteriaId(task._id);
    try {
      const updated = await toggleCriteria(task._id, index, checked);
      setTasks((prev) =>
        prev.map((t) => (String(t._id) === String(updated._id) ? updated : t))
      );
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSavingCriteriaId(null);
    }
  };

  const onSubmitReview = async (decision) => {
    if (!reviewingTask) return;
    setError("");
    setNotice("");
    try {
      await reviewTask(reviewingTask._id, decision, reviewComment);
      setNotice(
        decision === "approve"
          ? `Approved "${reviewingTask.title}" — marked Done.`
          : `Requested changes on "${reviewingTask.title}" — moved back to In Progress.`
      );
      setReviewingTask(null);
      setReviewComment("");
      await loadBoard();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const onSubmitDelay = async (e) => {
    e.preventDefault();
    if (!delayTask) return;
    setError("");
    setNotice("");
    try {
      const approval = await reportDelay(delayTask._id, delayDays, delayReason);
      setNotice(
        `Delay reported! Risk Alert created in Approvals: "${approval.title}" (${approval.summary}).`
      );
      setDelayTask(null);
      setDelayDays(3);
      setDelayReason("");
      await loadBoard();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const onExportCalendar = () => {
    const ok = exportProjectIcs(project, tasks);
    if (ok) {
      setNotice("Calendar file (.ics) downloaded — import into Google Calendar, Outlook, or Apple Calendar.");
    } else {
      setError("No tasks with due dates to export.");
    }
  };

  const onDropOnColumn = async (targetColKey) => {
    setDragOverCol(null);
    if (!dragTaskId) return;
    const task = tasks.find((t) => t._id === dragTaskId);
    setDragTaskId(null);
    if (!task || task.status === targetColKey) return;
    if (!canTouch(task)) {
      setError("You can only move tasks assigned to you.");
      return;
    }
    if (targetColKey === "done") {
      setError('Tasks move to "Done" only through the Review button (Definition of Done).');
      return;
    }
    await onMoveStatus(task, targetColKey);
  };

  const onDeleteProject = async () => {
    setError("");
    setDeletingProject(true);
    try {
      await deleteProject(projectId);
      navigate("/projects");
    } catch (err) {
      setError(getErrorMessage(err));
      setDeletingProject(false);
    }
  };

  const fillDemoTranscript = () => {
    const firstMember = members[0]?.name || "Sejal";
    const secondMember = members[1]?.name || "Satya";
    setMeetingTranscript(
      [
        `${firstMember} will build the Webhook Signature Middleware by Friday.`,
        `${secondMember} needs to fix the mobile checkout validation error by tomorrow.`,
        `Also prepare integration unit tests and API documentation in 3 days.`,
      ].join("\n")
    );
  };

  const onExtractMeeting = async (e) => {
    e.preventDefault();
    if (!meetingAudio && !meetingTranscript.trim()) {
      setError("Upload an audio file or paste a meeting transcript.");
      return;
    }
    setError("");
    setNotice("");
    setMeetingBanner(null);
    setExtractingMeeting(true);
    try {
      const fd = new FormData();
      fd.append("projectId", projectId);
      if (meetingTranscript.trim()) fd.append("transcript", meetingTranscript.trim());
      if (meetingAudio) fd.append("audio", meetingAudio);
      const data = await extractMeetingActions(fd);
      setShowMeetingModal(false);
      setMeetingAudio(null);
      setMeetingTranscript("");
      setMeetingBanner({
        actionCount: data.actionCount,
      });
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setExtractingMeeting(false);
    }
  };

  if (!user.workspace) return <Navigate to="/dashboard" replace />;
  if (loading) return <SkeletonLoader variant="board" />;

  return (
    <div className="board-page">
      <div className="board-header">
        <div>
          <div className="stitch-page-head-meta">
            <Link to="/projects" className="mono-label" style={{ textDecoration: "none" }}>&larr; ALL PROJECTS</Link>
            <span className="mono-label mono-label-accent">03 // EXECUTION BOARD</span>
          </div>
          <h1>{project ? project.name : "Project Board"}</h1>
          {project?.description && <p className="muted" style={{ marginBottom: 0 }}>{project.description}</p>}
        </div>
        <div className="board-header-actions">
          <div className="view-toggle">
            <button
              type="button"
              className={`tab ${viewMode === "board" ? "active" : ""}`}
              onClick={() => setViewMode("board")}
            >
              Kanban Board
            </button>
            <button
              type="button"
              className={`tab ${viewMode === "graph" ? "active" : ""}`}
              onClick={() => setViewMode("graph")}
            >
              Dependency Graph
            </button>
          </div>
          <button className="btn btn-ghost" type="button" onClick={onExportCalendar}>
            Export Calendar (.ics)
          </button>
          <button
            className="btn btn-ghost"
            type="button"
            onClick={() => {
              setError("");
              setShowMeetingModal(true);
            }}
          >
            Meeting &rarr; Tasks
          </button>
          {isStaff && (
            <button className="btn" style={{ width: "auto" }} onClick={() => setShowCreate((v) => !v)}>
              {showCreate ? "Close form" : "+ New Task"}
            </button>
          )}
          {isAdmin && (
            <button
              type="button"
              className="btn btn-danger-ghost"
              style={{ width: "auto" }}
              onClick={() => setConfirmDeleteProject(true)}
            >
              Delete Project
            </button>
          )}
        </div>
      </div>

      {notice && <div className="success" role="status">{notice}</div>}
      {meetingBanner && (
        <div className="success" role="status" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <span>AI extracted {meetingBanner.actionCount} task(s) from the meeting — approval required before creating tasks.</span>
          <Link to="/approvals" style={{ fontWeight: 600 }}>Review in Approvals &rarr;</Link>
        </div>
      )}
      {error && <div className="error" role="alert">{error}</div>}

      {showCreate && isStaff && (
        <form className="card" onSubmit={onCreateTask}>
          <h2>Create Task</h2>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="t-title">Title *</label>
              <input
                id="t-title"
                required
                placeholder="e.g. Build Login API"
                value={newTask.title}
                onChange={(e) => setNewTask({ ...newTask, title: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="t-assignee">Assignee</label>
              <select
                id="t-assignee"
                value={newTask.assignee}
                onChange={(e) => setNewTask({ ...newTask, assignee: e.target.value })}
              >
                <option value="">Unassigned</option>
                {members.map((m) => (
                  <option key={m._id} value={m._id}>
                    {m.name} ({m.role})
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="t-due">Due Date</label>
              <input
                id="t-due"
                type="date"
                value={newTask.dueDate}
                onChange={(e) => setNewTask({ ...newTask, dueDate: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="t-desc">Description</label>
              <input
                id="t-desc"
                placeholder="Optional details"
                value={newTask.description}
                onChange={(e) => setNewTask({ ...newTask, description: e.target.value })}
              />
            </div>
          </div>

          <div className="field">
            <label htmlFor="t-criteria">Acceptance Criteria (one per line — Definition of Done)</label>
            <textarea
              id="t-criteria"
              rows={3}
              placeholder={"Unit tests pass\nAPI documented\nNo console errors"}
              value={newTask.criteriaText}
              onChange={(e) => setNewTask({ ...newTask, criteriaText: e.target.value })}
            />
          </div>

          {tasks.length > 0 && (
            <div className="field">
              <label>Depends On (tasks that must finish first)</label>
              <div className="dep-picker">
                {tasks.map((t) => (
                  <label key={t._id} className="dep-option">
                    <input
                      type="checkbox"
                      checked={newTask.dependsOn.includes(t._id)}
                      onChange={() => toggleDepSelection(t._id)}
                    />
                    <span>{t.title}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          <button className="btn" style={{ width: "auto" }} type="submit" disabled={saving}>
            {saving ? "Creating..." : "Create Task"}
          </button>
        </form>
      )}

      {viewMode === "graph" ? (
        <DependencyGraph
          tasks={tasks}
          onSelectDelay={(t) => {
            setDelayTask(t);
            setDelayDays(3);
            setDelayReason("");
          }}
        />
      ) : (
      <>
      {/* Image 3: Board Search, Filter Select & Only-Mine Checkbox */}
      <div className="jira-toolbar">
        <div className="jira-search-box">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.3-4.3" />
          </svg>
          <input
            type="text"
            placeholder="Search"
            aria-label="Filter tasks on board"
            value={boardSearch}
            onChange={(e) => setBoardSearch(e.target.value)}
          />
        </div>
        <select
          className="jira-filter-select"
          aria-label="Filter tasks by state"
          value={quickFilter}
          onChange={(e) => setQuickFilter(e.target.value)}
        >
          <option value="all">All tasks</option>
          <option value="mine">Assigned to me</option>
          <option value="blocked">Blocked tasks</option>
          <option value="overdue">Overdue tasks</option>
        </select>
        <label className="jira-filter-check">
          <input
            type="checkbox"
            checked={quickFilter === "mine"}
            onChange={(e) => setQuickFilter(e.target.checked ? "mine" : "all")}
          />
          <span>Only my tasks</span>
        </label>
      </div>

      <div className="jira-board">
        {COLUMNS.map((col) => {
          const query = boardSearch.trim().toLowerCase();
          const colTasks = tasks.filter((t) => {
            if (t.status !== col.key) return false;
            if (query) {
              const hay = `${t.title} ${t.description || ""} ${t.assignee?.name || ""}`.toLowerCase();
              if (!hay.includes(query)) return false;
            }
            if (quickFilter === "mine" && (!t.assignee || String(t.assignee._id || t.assignee) !== String(user._id))) {
              return false;
            }
            if (quickFilter === "blocked" && !(t.dependsOn || []).some((d) => d.status !== "done" && d.status !== "in_review")) {
              return false;
            }
            if (quickFilter === "overdue" && !isTaskOverdue(t)) {
              return false;
            }
            return true;
          });

          return (
            <div
              key={col.key}
              className={`jira-column ${dragOverCol === col.key ? "column-drop-active" : ""}`}
              onDragOver={(e) => {
                e.preventDefault();
                if (dragOverCol !== col.key) setDragOverCol(col.key);
              }}
              onDragLeave={() => setDragOverCol(null)}
              onDrop={(e) => {
                e.preventDefault();
                onDropOnColumn(col.key);
              }}
            >
              <div className={`jira-column-head jira-col-head-${col.key}`}>
                <h3>
                  {col.label} ({colTasks.length})
                </h3>
                <span className="jira-col-dots" aria-hidden="true">•••</span>
              </div>

              {colTasks.length === 0 ? (
                <p className="muted small" style={{ padding: "4px 6px 12px" }}>No tasks</p>
              ) : (
                colTasks.map((task) => {
                  const editable = canTouch(task);
                  const totalCriteria = (task.acceptanceCriteria || []).length;
                  const uncheckedCount = (task.acceptanceCriteria || []).filter((c) => !c.checked).length;
                  const doneCriteria = totalCriteria - uncheckedCount;
                  const isCriteriaSaving = savingCriteriaId === task._id;
                  // Mirrors the backend rule: a prerequisite unlocks once it reaches in_review or done.
                  const isDepSatisfied = (d) => d.status === "done" || d.status === "in_review";
                  const blockedBy = (task.dependsOn || []).filter((d) => !isDepSatisfied(d));
                  const isBlocked = blockedBy.length > 0;
                  const blockedTitle = `Blocked by: ${blockedBy.map((d) => d.title).join(", ")}`;
                  const overdue = isTaskOverdue(task);
                  const dotClass =
                    task.status === "done"
                      ? "kb-dot-done"
                      : overdue || isBlocked
                        ? "kb-dot-danger"
                        : task.status === "in_progress" || task.status === "in_review"
                          ? "kb-dot-warn"
                          : "kb-dot-ok";
                  const canReview =
                    isStaff &&
                    task.status === "in_review" &&
                    (user.role === "admin" || String(task.assignee?._id) !== String(user._id));

                  return (
                    <div
                      key={task._id}
                      className={`jira-card ${editable && task.status !== "done" ? "task-draggable" : ""}`}
                      draggable={editable && task.status !== "done"}
                      onDragStart={() => setDragTaskId(task._id)}
                      onDragEnd={() => {
                        setDragTaskId(null);
                        setDragOverCol(null);
                      }}
                    >
                      <div className="kb-card-date-row">
                        <span className={`kb-dot ${dotClass}`} />
                        <span className={overdue ? "text-danger" : ""}>
                          {formatDate(task.dueDate)}
                        </span>
                      </div>

                      <div className="jira-card-title">{task.title}</div>
                      {task.description && <p className="task-desc">{task.description}</p>}

                      {task.dependsOn?.length > 0 && (
                        <div className="jira-labels">
                          {isBlocked && (
                            <span className="jira-label jira-label-blocked" title={blockedTitle}>
                              Blocked ({blockedBy.length})
                            </span>
                          )}
                          {(task.dependsOn || []).map((d) => {
                            const depReady = isDepSatisfied(d);
                            return (
                              <span
                                key={d._id}
                                className={`jira-label ${depReady ? "jira-label-dep-done" : "jira-label-dep-wait"}`}
                                title={`Depends on ${d.title} (${d.status.replace("_", " ")})`}
                              >
                                {depReady ? "✓ " : "⏳ "}
                                {d.title}
                              </span>
                            );
                          })}
                        </div>
                      )}

                      {totalCriteria > 0 && (
                        <div className="criteria-list">
                          <div className="criteria-title">
                            Acceptance Criteria ({doneCriteria}/{totalCriteria})
                          </div>
                          {task.acceptanceCriteria.map((c, idx) => (
                            <label key={idx} className="criteria-item">
                              <input
                                type="checkbox"
                                checked={c.checked}
                                disabled={!editable || task.status === "done" || isCriteriaSaving}
                                onChange={(e) => onToggleCriteria(task, idx, e.target.checked)}
                              />
                              <span className={c.checked ? "checked-text" : ""}>{c.text}</span>
                            </label>
                          ))}
                        </div>
                      )}

                      {task.reviewComment && (
                        <div className="review-note">
                          <strong>Review note:</strong> {task.reviewComment}
                        </div>
                      )}

                      <div className="jira-card-footer">
                        <div className="jira-footer-left">
                          <span className="kb-count-chip" title="Review notes">
                            💬 {task.reviewComment ? 1 : 0}
                          </span>
                          <span className="kb-count-chip" title="Acceptance criteria progress">
                            📄 {doneCriteria}/{totalCriteria}
                          </span>
                        </div>
                        <div className="kb-assignee-right">
                          <span>{task.assignee ? task.assignee.name : "Unassigned"}</span>
                          <div
                            className={`jira-avatar-sm ${task.assignee ? "" : "jira-avatar-unassigned"}`}
                            title={task.assignee ? `Assigned to ${task.assignee.name}` : "Unassigned"}
                          >
                            {task.assignee ? getInitials(task.assignee.name) : "—"}
                          </div>
                        </div>
                      </div>

                      <div className="task-actions">
                        {editable && task.status === "todo" && (
                          <button
                            className={`btn-sm ${isBlocked ? "" : "btn-primary-sm"}`}
                            disabled={isBlocked}
                            title={isBlocked ? blockedTitle : "Start working on this task"}
                            onClick={() => onMoveStatus(task, "in_progress")}
                          >
                            {isBlocked ? "Blocked" : "Start"}
                          </button>
                        )}
                        {editable && task.status === "in_progress" && (
                          <button
                            className="btn-sm"
                            disabled={isBlocked || isCriteriaSaving}
                            onClick={() => onMoveStatus(task, "in_review")}
                            title={
                              isCriteriaSaving
                                ? "Saving acceptance criteria..."
                                : isBlocked
                                  ? blockedTitle
                                  : uncheckedCount > 0
                                    ? "Tick all acceptance criteria first"
                                    : ""
                            }
                          >
                            {isCriteriaSaving ? "Saving..." : "Send to Review"}
                          </button>
                        )}
                        {canReview && (
                          <button
                            className="btn-sm btn-primary-sm"
                            onClick={() => {
                              setReviewingTask(task);
                              setReviewComment("");
                            }}
                          >
                            Review
                          </button>
                        )}
                        {editable && task.status !== "done" && (
                          <button
                            className="btn-sm btn-warn-sm"
                            onClick={() => {
                              setDelayTask(task);
                              setDelayDays(3);
                              setDelayReason("");
                            }}
                          >
                            Report Delay
                          </button>
                        )}
                        {isStaff && (
                          <button
                            className="btn-sm"
                            onClick={() => openEditModal(task)}
                          >
                            Edit
                          </button>
                        )}
                        {task.dueDate && (
                          <a
                            className="btn-sm btn-cal-sm"
                            href={buildGoogleCalendarUrl(task, project?.name)}
                            target="_blank"
                            rel="noreferrer"
                            title="Add this task deadline to Google Calendar"
                          >
                            + Google Cal
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })
              )}

              {col.key === "todo" && isStaff && (
                <button
                  type="button"
                  className="kb-add-task-footer"
                  onClick={() => setShowCreate(true)}
                >
                  + Add task
                </button>
              )}
            </div>
          );
        })}
      </div>
      </>
      )}

      {/* Review Modal */}
      {reviewingTask && (
        <div className="modal-backdrop" onClick={() => setReviewingTask(null)}>
          <div className="modal card" onClick={(e) => e.stopPropagation()}>
            <h2>Review: {reviewingTask.title}</h2>
            <p className="muted">Verify acceptance criteria, then Approve (Done) or Request Changes.</p>
            <div className="field">
              <label htmlFor="rev-comment">Comment (required if requesting changes)</label>
              <textarea
                id="rev-comment"
                rows={3}
                placeholder="Looks great / Please fix edge case..."
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
              />
            </div>
            <div className="modal-actions">
              <button className="btn btn-success" onClick={() => onSubmitReview("approve")}>
                Approve (Done)
              </button>
              <button className="btn btn-danger" onClick={() => onSubmitReview("changes")}>
                Request Changes
              </button>
              <button className="btn btn-ghost" onClick={() => setReviewingTask(null)}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Report Delay Modal */}
      {delayTask && (
        <div className="modal-backdrop" onClick={() => setDelayTask(null)}>
          <form className="modal card" onSubmit={onSubmitDelay} onClick={(e) => e.stopPropagation()}>
            <h2>Report Delay: {delayTask.title}</h2>
            <p className="muted">
              The dependency graph will trace all downstream tasks and create a Risk Alert proposal in Approvals.
              Dates will only change after an Admin approves it.
            </p>
            <div className="field">
              <label htmlFor="delay-days">Delay (days)</label>
              <input
                id="delay-days"
                type="number"
                min={1}
                max={365}
                required
                value={delayDays}
                onChange={(e) => setDelayDays(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="delay-reason">Reason</label>
              <input
                id="delay-reason"
                placeholder="e.g. Waiting for third-party API credentials"
                value={delayReason}
                onChange={(e) => setDelayReason(e.target.value)}
              />
            </div>
            <div className="modal-actions">
              <button className="btn" type="submit">Create Risk Alert</button>
              <button className="btn btn-ghost" type="button" onClick={() => setDelayTask(null)}>
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}
      {/* Edit Task Modal */}
      {editingTask && (
        <div className="modal-backdrop" onClick={() => setEditingTask(null)}>
          <form
            className="modal card"
            style={{ maxWidth: 560, maxHeight: "90vh", overflowY: "auto" }}
            onSubmit={onSaveEditTask}
            onClick={(e) => e.stopPropagation()}
          >
            <h2>Edit Task</h2>
            <div className="field">
              <label htmlFor="edit-title">Title *</label>
              <input
                id="edit-title"
                required
                value={editForm.title}
                onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
              />
            </div>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="edit-assignee">Assignee</label>
                <select
                  id="edit-assignee"
                  value={editForm.assignee}
                  onChange={(e) => setEditForm({ ...editForm, assignee: e.target.value })}
                >
                  <option value="">Unassigned</option>
                  {members.map((m) => (
                    <option key={m._id} value={m._id}>
                      {m.name} ({m.role})
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="edit-due">Due Date</label>
                <input
                  id="edit-due"
                  type="date"
                  value={editForm.dueDate}
                  onChange={(e) => setEditForm({ ...editForm, dueDate: e.target.value })}
                />
              </div>
            </div>
            <div className="field">
              <label htmlFor="edit-desc">Description</label>
              <input
                id="edit-desc"
                value={editForm.description}
                onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="edit-criteria">Acceptance Criteria (one per line — existing ticks are preserved)</label>
              <textarea
                id="edit-criteria"
                rows={3}
                value={editForm.criteriaText}
                onChange={(e) => setEditForm({ ...editForm, criteriaText: e.target.value })}
              />
            </div>
            {tasks.length > 1 && (
              <div className="field">
                <label>Depends On</label>
                <div className="dep-picker">
                  {tasks
                    .filter((t) => String(t._id) !== String(editingTask._id))
                    .map((t) => (
                      <label key={t._id} className="dep-option">
                        <input
                          type="checkbox"
                          checked={editForm.dependsOn.includes(String(t._id))}
                          onChange={() => toggleEditDepSelection(String(t._id))}
                        />
                        <span>{t.title}</span>
                      </label>
                    ))}
                </div>
              </div>
            )}
            <div className="modal-actions">
              <button className="btn" type="submit" disabled={savingEdit}>
                {savingEdit ? "Saving..." : "Save changes"}
              </button>
              <button className="btn btn-ghost" type="button" onClick={() => setEditingTask(null)}>
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Meeting Transcription -> Actions Modal */}
      {showMeetingModal && (
        <div className="modal-backdrop" onClick={() => !extractingMeeting && setShowMeetingModal(false)}>
          <form
            className="modal card"
            style={{ maxWidth: 560, maxHeight: "90vh", overflowY: "auto" }}
            onSubmit={onExtractMeeting}
            onClick={(e) => e.stopPropagation()}
          >
            <h2>Meeting &rarr; Tasks</h2>
            <p className="muted">
              Upload meeting audio or paste transcript notes. AI proposes action items in the Approvals Inbox — nothing is added until approved.
            </p>

            <div className="field">
              <label htmlFor="meeting-audio">Audio Recording (optional, max 15MB)</label>
              <input
                id="meeting-audio"
                type="file"
                accept="audio/*"
                onChange={(e) => setMeetingAudio(e.target.files?.[0] || null)}
                disabled={extractingMeeting}
              />
            </div>

            <div className="field">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                <label htmlFor="meeting-transcript" style={{ marginBottom: 0 }}>
                  Meeting Transcript
                </label>
                <button
                  type="button"
                  className="btn-sm"
                  onClick={fillDemoTranscript}
                  disabled={extractingMeeting}
                >
                  Use Demo Transcript
                </button>
              </div>
              <textarea
                id="meeting-transcript"
                rows={5}
                placeholder="Paste meeting notes or speech transcript (e.g. Sejal will build Webhook Middleware by Friday...)"
                value={meetingTranscript}
                onChange={(e) => setMeetingTranscript(e.target.value)}
                disabled={extractingMeeting}
              />
            </div>

            <div className="modal-actions">
              <button
                className="btn"
                type="submit"
                disabled={extractingMeeting || (!meetingAudio && !meetingTranscript.trim())}
              >
                {extractingMeeting ? "Extracting actions..." : "Extract Meeting Actions"}
              </button>
              <button
                className="btn btn-ghost"
                type="button"
                disabled={extractingMeeting}
                onClick={() => setShowMeetingModal(false)}
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Project Confirmation Modal */}
      {confirmDeleteProject && (
        <div className="modal-backdrop" onClick={() => !deletingProject && setConfirmDeleteProject(false)}>
          <div className="modal card" onClick={(e) => e.stopPropagation()}>
            <h2>Delete Project: {project?.name}</h2>
            <p className="muted">
              This will permanently delete <strong>{project?.name}</strong> and all {tasks.length} of its task(s). This action cannot be undone.
            </p>
            <div className="modal-actions">
              <button
                type="button"
                className="btn btn-danger"
                disabled={deletingProject}
                onClick={onDeleteProject}
              >
                {deletingProject ? "Deleting..." : "Delete Project"}
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                disabled={deletingProject}
                onClick={() => setConfirmDeleteProject(false)}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
