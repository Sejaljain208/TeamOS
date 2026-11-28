import Project from "../models/Project.js";
import Task from "../models/Task.js";
import User from "../models/User.js";
import Approval from "../models/Approval.js";
import { logAction } from "../services/auditService.js";
import { PROJECT_TEMPLATES, findTemplate, summarizeTemplate } from "../data/projectTemplates.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { HttpError } from "../utils/HttpError.js";

const DAY_MS = 24 * 60 * 60 * 1000;

// POST /api/projects  (admin)
export const createProject = asyncHandler(async (req, res) => {
  const name = req.body.name?.trim();
  if (!name) throw new HttpError(400, "Project name is required");

  const project = await Project.create({
    workspace: req.workspaceId,
    name,
    description: req.body.description || "",
    createdBy: req.user._id,
  });

  await logAction({
    workspace: req.workspaceId,
    actorUser: req.user._id,
    action: "project.created",
    entityType: "Project",
    entityId: project._id,
    message: `${req.user.name} created project "${project.name}"`,
  });
  res.status(201).json(project);
});

// GET /api/projects
export const listProjects = asyncHandler(async (req, res) => {
  const projects = await Project.find({ workspace: req.workspaceId }).sort({ createdAt: -1 });
  res.json(projects);
});

// GET /api/projects/templates
export const listTemplates = asyncHandler(async (req, res) => {
  res.json(PROJECT_TEMPLATES.map(summarizeTemplate));
});

// POST /api/projects/from-template  body: { templateId, name, startDate, defaultAssignee, taskOverrides }  (admin)
export const createProjectFromTemplate = asyncHandler(async (req, res) => {
  const tpl = findTemplate(req.body.templateId);
  if (!tpl) throw new HttpError(404, "Template not found");

  const name = (req.body.name || tpl.name).trim();
  if (!name) throw new HttpError(400, "Project name is required");

  // startDate is "YYYY-MM-DD"; default to today. Use UTC midnight so offsets are whole days.
  const start = req.body.startDate ? new Date(`${req.body.startDate}T00:00:00.000Z`) : new Date();
  if (Number.isNaN(start.getTime())) throw new HttpError(400, "Invalid start date");

  const defaultAssignee = req.body.defaultAssignee || null;
  const taskOverrides =
    req.body.taskOverrides && typeof req.body.taskOverrides === "object" ? req.body.taskOverrides : {};

  // Validate any supplied assignees belong to this workspace before creating anything.
  const assigneeIds = new Set();
  if (defaultAssignee) assigneeIds.add(String(defaultAssignee));
  for (const ov of Object.values(taskOverrides)) {
    if (ov?.assignee) assigneeIds.add(String(ov.assignee));
  }
  if (assigneeIds.size > 0) {
    const validCount = await User.countDocuments({
      _id: { $in: [...assigneeIds] },
      workspace: req.workspaceId,
    });
    if (validCount !== assigneeIds.size) {
      throw new HttpError(400, "One or more assignees are not in your workspace");
    }
  }

  // Validate any custom dueDates before creating the project.
  const parsedDueByKey = new Map();
  for (const t of tpl.tasks) {
    const ov = taskOverrides[t.key];
    if (ov && Object.prototype.hasOwnProperty.call(ov, "dueDate")) {
      if (!ov.dueDate) {
        parsedDueByKey.set(t.key, null);
      } else {
        const d = new Date(`${ov.dueDate}T00:00:00.000Z`);
        if (Number.isNaN(d.getTime())) throw new HttpError(400, `Invalid due date for "${t.title}"`);
        parsedDueByKey.set(t.key, d);
      }
    } else {
      parsedDueByKey.set(t.key, new Date(start.getTime() + t.dueInDays * DAY_MS));
    }
  }

  const project = await Project.create({
    workspace: req.workspaceId,
    name,
    description: tpl.description,
    createdBy: req.user._id,
  });

  try {
    // Pre-generate ids so dependency keys can be resolved to real task ids in one insert.
    const idByKey = new Map(tpl.tasks.map((t) => [t.key, new Task()._id]));
    const docs = tpl.tasks.map((t) => {
      const ov = taskOverrides[t.key];
      const assignee =
        ov && Object.prototype.hasOwnProperty.call(ov, "assignee")
          ? ov.assignee || null
          : defaultAssignee;
      return {
        _id: idByKey.get(t.key),
        workspace: req.workspaceId,
        project: project._id,
        title: t.title,
        description: t.description,
        assignee,
        dueDate: parsedDueByKey.get(t.key),
        dependsOn: t.dependsOnKeys.map((k) => idByKey.get(k)),
        acceptanceCriteria: t.acceptanceCriteria.map((text) => ({ text })),
      };
    });
    const tasks = await Task.insertMany(docs);

    await logAction({
      workspace: req.workspaceId,
      actorUser: req.user._id,
      action: "project.created_from_template",
      entityType: "Project",
      entityId: project._id,
      message: `${req.user.name} created project "${project.name}" from template "${tpl.name}" (${tasks.length} tasks)`,
      meta: { templateId: tpl.id },
    });
    res.status(201).json({ project, tasks });
  } catch (err) {
    // Don't leave an empty half-created project behind.
    await Task.deleteMany({ project: project._id });
    await Project.deleteOne({ _id: project._id });
    throw err;
  }
});

// GET /api/projects/:id
export const getProject = asyncHandler(async (req, res) => {
  const project = await Project.findOne({ _id: req.params.id, workspace: req.workspaceId });
  if (!project) throw new HttpError(404, "Project not found");
  res.json(project);
});

// DELETE /api/projects/:id  (admin)
export const deleteProject = asyncHandler(async (req, res) => {
  const project = await Project.findOne({ _id: req.params.id, workspace: req.workspaceId });
  if (!project) throw new HttpError(404, "Project not found");

  const projectTasks = await Task.find({ workspace: req.workspaceId, project: project._id }).select("_id");
  const taskIds = projectTasks.map((t) => t._id);

  if (taskIds.length > 0) {
    await Task.updateMany(
      { workspace: req.workspaceId, dependsOn: { $in: taskIds } },
      { $pull: { dependsOn: { $in: taskIds } } }
    );
    await Approval.deleteMany({
      workspace: req.workspaceId,
      status: "pending",
      "payload.delayedTaskId": { $in: taskIds },
    });
    await Task.deleteMany({ workspace: req.workspaceId, project: project._id });
  }

  await Project.deleteOne({ _id: project._id, workspace: req.workspaceId });

  await logAction({
    workspace: req.workspaceId,
    actorUser: req.user._id,
    action: "project.deleted",
    entityType: "Project",
    entityId: project._id,
    message: `${req.user.name} deleted project "${project.name}" (${taskIds.length} task(s) removed)`,
    meta: { deletedTasks: taskIds.length },
  });

  res.json({ message: `Deleted project "${project.name}"`, deletedTasks: taskIds.length });
});
