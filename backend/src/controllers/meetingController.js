import Approval from "../models/Approval.js";
import Project from "../models/Project.js";
import User from "../models/User.js";
import { extractMeetingActions } from "../services/meetingService.js";
import { logAction } from "../services/auditService.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { HttpError } from "../utils/HttpError.js";

const matchMemberByName = (assigneeName, members) => {
  const target = String(assigneeName || "").trim().toLowerCase();
  if (!target) return null;

  return (
    members.find((m) => String(m.name || "").trim().toLowerCase() === target) ||
    members.find((m) => {
      const lower = String(m.name || "").trim().toLowerCase();
      return lower.startsWith(target) || target.startsWith(lower.split(/\s+/)[0]);
    }) ||
    null
  );
};

const safeDueDateIso = (raw) => {
  if (!raw) return null;
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
};

// POST /api/meetings/extract   (multipart/form-data or JSON: { projectId, transcript, audio })
export const extractMeeting = asyncHandler(async (req, res) => {
  const { projectId } = req.body;
  const transcriptText = req.body.transcript || req.body.transcriptText || "";

  if (!projectId) throw new HttpError(400, "projectId is required");

  const project = await Project.findOne({ _id: projectId, workspace: req.workspaceId });
  if (!project) throw new HttpError(404, "Project not found in your workspace");

  if (!req.file && !String(transcriptText).trim()) {
    throw new HttpError(400, "Upload an audio file or paste a meeting transcript");
  }

  const members = await User.find({ workspace: req.workspaceId }).select("name email role");

  const { transcript, actions } = await extractMeetingActions({
    audioBuffer: req.file?.buffer || null,
    mimeType: req.file?.mimetype || "",
    transcriptText,
    members,
  });

  if (!actions || actions.length === 0) {
    throw new HttpError(
      400,
      "No actionable tasks were found in the meeting content. Try clearer action sentences (e.g. 'Sejal will fix login by Friday')."
    );
  }

  const tasks = actions
    .filter((a) => a?.title?.trim())
    .map((a) => {
      const matched = matchMemberByName(a.assigneeName, members);
      return {
        title: String(a.title).trim(),
        description: String(a.description || "").trim(),
        assignee: matched ? matched._id : null,
        assigneeName: matched ? matched.name : String(a.assigneeName || "").trim(),
        dueDate: safeDueDateIso(a.dueDate),
        acceptanceCriteria: Array.isArray(a.acceptanceCriteria) ? a.acceptanceCriteria : [],
      };
    });

  if (tasks.length === 0) {
    throw new HttpError(400, "No valid task titles could be extracted from the meeting");
  }

  const approval = await Approval.create({
    workspace: req.workspaceId,
    type: "create_tasks",
    status: "pending",
    title: `Meeting Actions: ${project.name} (${tasks.length} task${tasks.length === 1 ? "" : "s"})`,
    summary: `AI extracted ${tasks.length} proposed task(s) from ${
      req.file ? `meeting audio (${req.file.originalname})` : "meeting transcript"
    }. Approve to add them to the board.`,
    payload: {
      projectId: project._id,
      projectName: project.name,
      transcript,
      tasks,
    },
    proposedBy: { kind: "ai", user: req.user._id },
  });

  await logAction({
    workspace: req.workspaceId,
    actorKind: "ai",
    actorUser: null,
    onBehalfOf: req.user._id,
    action: "ai.meeting_actions_proposed",
    entityType: "Approval",
    entityId: approval._id,
    message: `AI extracted ${tasks.length} task proposal(s) from a meeting for "${project.name}"`,
    meta: {
      projectId: project._id,
      projectName: project.name,
      actionCount: tasks.length,
      source: req.file ? "audio" : "transcript",
    },
  });

  res.status(201).json({
    approval,
    transcript,
    actionCount: tasks.length,
  });
});
