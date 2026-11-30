import Task from "../models/Task.js";
import Project from "../models/Project.js";
import User from "../models/User.js";
import Approval from "../models/Approval.js";
import { logAction } from "../services/auditService.js";
import { getDownstream, wouldCreateCycle } from "../services/graphService.js";
import { embedText } from "../services/embeddingService.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { HttpError } from "../utils/HttpError.js";

const computeTaskEmbeddingSafe = async (title, description = "") => {
  try {
    return await embedText(`${title || ""} ${description || ""}`);
  } catch {
    return [];
  }
};

const STAFF = ["admin", "reviewer"];
const DAY_MS = 24 * 60 * 60 * 1000;

// ---------- small helpers ----------
const sameId = (a, b) => Boolean(a && b && String(a) === String(b));
const unique = (arr) => [...new Set(arr.map(String))];

// Find a task, but ONLY inside this user's workspace (tenant isolation).
const loadTask = async (req) => {
  const task = await Task.findOne({ _id: req.params.id, workspace: req.workspaceId });
  if (!task) throw new HttpError(404, "Task not found");
  return task;
};

// A member can only touch their own tasks. An admin or reviewer can touch any task.
const assertCanTouch = (req, task) => {
  if (!STAFF.includes(req.user.role) && !sameId(task.assignee, req.user._id)) {
    throw new HttpError(403, "You can only change your own tasks");
  }
};

// The project, the assignee and the dependencies must all belong to the same workspace.
const validateRefs = async (workspaceId, { project, assignee, dependsOn }) => {
  if (project) {
    const found = await Project.findOne({ _id: project, workspace: workspaceId });
    if (!found) throw new HttpError(400, "Project not found in your workspace");
  }
  if (assignee) {
    const found = await User.findOne({ _id: assignee, workspace: workspaceId });
    if (!found) throw new HttpError(400, "Assignee is not in your workspace");
  }
  if (dependsOn && dependsOn.length) {
    const count = await Task.countDocuments({ _id: { $in: dependsOn }, workspace: workspaceId });
    if (count !== dependsOn.length) throw new HttpError(400, "Some dependencies are not in your workspace");
  }
};

// Rebuilds the criteria list from an edit. Items can be plain strings or { _id, text, checked }.
// Existing items keep their ticked state, so editing the list never wipes progress.
const mergeCriteria = (existing, incoming) => {
  const checkedById = new Map(existing.map((c) => [String(c._id), Boolean(c.checked)]));
  const checkedByText = new Map();
  for (const c of existing) {
    const key = String(c.text || "").trim();
    if (!checkedByText.has(key)) checkedByText.set(key, []);
    checkedByText.get(key).push(Boolean(c.checked));
  }

  return incoming
    .map((item) => (typeof item === "string" ? { text: item } : item))
    .map((item) => ({ _id: item?._id, text: String(item?.text ?? "").trim(), checked: item?.checked }))
    .filter((item) => item.text)
    .map((item) => {
      let checked;
      if (typeof item.checked === "boolean") {
        checked = item.checked;
      } else if (item._id && checkedById.has(String(item._id))) {
        checked = checkedById.get(String(item._id));
      } else {
        const queue = checkedByText.get(item.text);
        checked = queue && queue.length > 0 ? queue.shift() : false;
      }
      return item._id ? { _id: item._id, text: item.text, checked } : { text: item.text, checked };
    });
};

const withRefs = (query) =>
  query.populate("assignee", "name email role").populate("dependsOn", "title status dueDate");

// ---------- create / read ----------

// POST /api/tasks  (admin, reviewer)
export const createTask = asyncHandler(async (req, res) => {
  const { project, title, description, assignee, dueDate } = req.body;
  const dependsOn = Array.isArray(req.body.dependsOn) ? unique(req.body.dependsOn) : [];
  const criteria = Array.isArray(req.body.acceptanceCriteria) ? req.body.acceptanceCriteria : [];

  if (!project || !title?.trim()) throw new HttpError(400, "Project and title are required");
  await validateRefs(req.workspaceId, { project, assignee, dependsOn });

  const embedding = await computeTaskEmbeddingSafe(title, description);

  const task = await Task.create({
    workspace: req.workspaceId,
    project,
    title,
    description,
    assignee: assignee || null,
    dueDate: dueDate || null,
    dependsOn,
    acceptanceCriteria: criteria.map((text) => ({ text })),
    embedding,
  });

  await logAction({
    workspace: req.workspaceId,
    actorUser: req.user._id,
    action: "task.created",
    entityType: "Task",
    entityId: task._id,
    message: `${req.user.name} created task "${task.title}"`,
  });
  res.status(201).json(task);
});

// GET /api/tasks?project=...&status=...
export const listTasks = asyncHandler(async (req, res) => {
  const filter = { workspace: req.workspaceId };
  if (req.query.project) filter.project = req.query.project;
  if (req.query.status) filter.status = req.query.status;
  res.json(await withRefs(Task.find(filter).sort({ createdAt: 1 })));
});

// GET /api/tasks/mine
export const myTasks = asyncHandler(async (req, res) => {
  const filter = { workspace: req.workspaceId, assignee: req.user._id };
  res.json(await withRefs(Task.find(filter).sort({ dueDate: 1 })));
});

// GET /api/tasks/verification-queue  (admin, reviewer)
export const getVerificationQueue = asyncHandler(async (req, res) => {
  const tasks = await Task.find({ workspace: req.workspaceId })
    .select("title description status project assignee acceptanceCriteria githubPr reviewComment dueDate updatedAt")
    .populate("project", "name")
    .populate("assignee", "name email role connectedApps")
    .sort({ updatedAt: -1 });
  res.json(tasks);
});

// GET /api/tasks/:id  (also returns "blocks": the tasks that depend on this one)
export const getTask = asyncHandler(async (req, res) => {
  const task = await withRefs(Task.findOne({ _id: req.params.id, workspace: req.workspaceId }));
  if (!task) throw new HttpError(404, "Task not found");
  const blocks = await Task.find({ workspace: req.workspaceId, dependsOn: task._id }).select("title status dueDate");
  res.json({ ...task.toObject(), blocks });
});

// ---------- update ----------

// PATCH /api/tasks/:id  (admin, reviewer)
export const updateTask = asyncHandler(async (req, res) => {
  const task = await loadTask(req);
  const { title, description, assignee, dueDate, dependsOn, acceptanceCriteria } = req.body;

  if (dependsOn !== undefined) {
    if (!Array.isArray(dependsOn)) throw new HttpError(400, "dependsOn must be an array of task ids");
    const deps = unique(dependsOn);
    await validateRefs(req.workspaceId, { dependsOn: deps });
    const all = await Task.find({ workspace: req.workspaceId }).select("dependsOn");
    if (wouldCreateCycle(task._id, deps, all)) {
      throw new HttpError(400, "This dependency would create a loop");
    }
    task.dependsOn = deps;
  }
  if (assignee !== undefined) {
    if (assignee) await validateRefs(req.workspaceId, { assignee });
    task.assignee = assignee || null;
  }
  if (title !== undefined) task.title = title;
  if (description !== undefined) task.description = description;
  if (dueDate !== undefined) task.dueDate = dueDate || null;
  if (Array.isArray(acceptanceCriteria)) {
    task.acceptanceCriteria = mergeCriteria(task.acceptanceCriteria, acceptanceCriteria);
  }
  if (title !== undefined || description !== undefined) {
    task.embedding = await computeTaskEmbeddingSafe(task.title, task.description);
  }
  await task.save();

  await logAction({
    workspace: req.workspaceId,
    actorUser: req.user._id,
    action: "task.updated",
    entityType: "Task",
    entityId: task._id,
    message: `${req.user.name} updated task "${task.title}"`,
  });
  res.json(task);
});

// PATCH /api/tasks/:id/status   body: { status }   (todo / in_progress / in_review)
export const moveStatus = asyncHandler(async (req, res) => {
  const { status } = req.body;
  if (status === "done") throw new HttpError(400, "A task becomes done only through review");
  if (!["todo", "in_progress", "in_review"].includes(status)) throw new HttpError(400, "Invalid status");

  const task = await loadTask(req);
  assertCanTouch(req, task);
  if (task.status === "done") throw new HttpError(400, "Task is already done");

  // Dependencies: a task cannot start (or be sent to review) until prerequisites reach in_review or done.
  if (status !== "todo" && task.dependsOn.length > 0) {
    const blockers = await Task.find({
      _id: { $in: task.dependsOn },
      workspace: req.workspaceId,
      status: { $nin: ["done", "in_review"] },
    }).select("title");
    if (blockers.length > 0) {
      throw new HttpError(400, `Blocked by unfinished task(s): ${blockers.map((b) => b.title).join(", ")}`);
    }
  }

  // Definition of Done: all acceptance criteria must be ticked before review
  if (status === "in_review") {
    const pending = task.acceptanceCriteria.filter((c) => !(c.checked || c.done)).length;
    if (pending > 0) throw new HttpError(400, `Tick all acceptance criteria first (${pending} left)`);
  }

  const from = task.status;
  task.status = status;
  await task.save();

  await logAction({
    workspace: req.workspaceId,
    actorUser: req.user._id,
    action: "task.status_changed",
    entityType: "Task",
    entityId: task._id,
    message: `${req.user.name} moved "${task.title}" from ${from} to ${status}`,
  });
  res.json(task);
});

// PATCH /api/tasks/:id/criteria/:index   body: { checked: true/false }
export const toggleCriteria = asyncHandler(async (req, res) => {
  const task = await loadTask(req);
  assertCanTouch(req, task);
  const item = task.acceptanceCriteria[Number(req.params.index)];
  if (!item) throw new HttpError(404, "Criteria not found");
  item.checked = Boolean(req.body.checked ?? req.body.done);
  task.markModified("acceptanceCriteria");
  await task.save();
  const populated = await withRefs(Task.findById(task._id));
  res.json(populated);
});

// ---------- review (admin, reviewer) ----------

// POST /api/tasks/:id/review   body: { decision: "approve" | "changes", comment }
export const reviewTask = asyncHandler(async (req, res) => {
  const { decision } = req.body;
  const comment = (req.body.comment || "").trim();
  if (!["approve", "changes"].includes(decision)) throw new HttpError(400, "decision must be approve or changes");

  const task = await loadTask(req);
  if (task.status !== "in_review") throw new HttpError(400, "Task is not waiting for review");
  if (sameId(task.assignee, req.user._id) && req.user.role !== "admin") {
    throw new HttpError(403, "You cannot review your own task");
  }
  if (decision === "changes" && !comment) throw new HttpError(400, "Write what needs to change");

  task.status = decision === "approve" ? "done" : "in_progress";
  task.reviewComment = comment;
  await task.save();

  await logAction({
    workspace: req.workspaceId,
    actorUser: req.user._id,
    action: decision === "approve" ? "task.approved" : "task.changes_requested",
    entityType: "Task",
    entityId: task._id,
    message:
      decision === "approve"
        ? `${req.user.name} approved "${task.title}" (done)`
        : `${req.user.name} requested changes on "${task.title}": ${comment}`,
  });
  res.json(task);
});

// ---------- delay -> risk -> approval (our key demo) ----------

// POST /api/tasks/:id/delay   body: { days, reason }
// Uses graph traversal to find every affected task and creates a PROPOSAL with new dates.
// Nothing is applied here. The dates change only after an admin approves the proposal.
export const reportDelay = asyncHandler(async (req, res) => {
  const days = Number(req.body.days);
  const reason = (req.body.reason || "").trim();
  if (!Number.isFinite(days) || days <= 0 || days > 365) throw new HttpError(400, "days must be between 1 and 365");

  const task = await loadTask(req);
  assertCanTouch(req, task);
  if (task.status === "done") throw new HttpError(400, "Task is already done");

  const all = await Task.find({ workspace: req.workspaceId }).select("title status dueDate dependsOn");
  const byId = new Map(all.map((t) => [String(t._id), t]));
  const downstreamIds = getDownstream(task._id, all);

  const affected = [String(task._id), ...downstreamIds]
    .map((tid) => byId.get(tid))
    .filter((t) => t && t.status !== "done");

  const changes = affected.map((t) => ({
    taskId: t._id,
    title: t.title,
    oldDueDate: t.dueDate || null,
    newDueDate: t.dueDate ? new Date(new Date(t.dueDate).getTime() + days * DAY_MS) : null,
  }));

  const approval = await Approval.create({
    workspace: req.workspaceId,
    type: "reschedule_tasks",
    title: `"${task.title}" delayed by ${days} day(s)`,
    summary: `${affected.length} task(s) affected, ${affected.length - 1} downstream. ${reason}`.trim(),
    payload: { delayedTaskId: task._id, days, reason, changes },
    proposedBy: { kind: "system", user: req.user._id },
  });

  await logAction({
    workspace: req.workspaceId,
    actorUser: req.user._id,
    action: "delay.reported",
    entityType: "Task",
    entityId: task._id,
    message: `${req.user.name} reported a ${days}-day delay on "${task.title}"`,
    meta: { approvalId: approval._id, affectedCount: affected.length },
  });
  res.status(201).json(approval);
});
