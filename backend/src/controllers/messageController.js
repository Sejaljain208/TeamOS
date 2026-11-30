import Message from "../models/Message.js";
import { analyzeChatMessage } from "../services/chatRiskService.js";
import { logAction } from "../services/auditService.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { HttpError } from "../utils/HttpError.js";

const populateMessage = (id) =>
  Message.findById(id).populate("sender", "name email role");

const emitToWorkspace = (req, event, payload) => {
  const io = req.app.get("io");
  if (!io) return;
  io.to(`workspace:${String(req.workspaceId)}`).emit(event, payload);
};

const applyRiskAnalysis = async ({ workspaceId, sender, msg, req }) => {
  const risk = await analyzeChatMessage({ workspaceId, sender, message: msg });

  if (risk.status === "risk_created") {
    msg.meta = {
      ...(msg.meta || {}),
      riskApprovalId: risk.approval._id,
      riskTitle: risk.approval.title,
      affectedCount: risk.affectedCount,
    };
    await msg.save();
    emitToWorkspace(req, "risk:alert", risk.approval);
  } else if (risk.status === "injection_blocked") {
    msg.meta = {
      ...(msg.meta || {}),
      promptInjectionBlocked: true,
      reason: risk.reason,
    };
    await msg.save();
  }

  return risk;
};

// GET /api/messages?channel=general&limit=50
export const listMessages = asyncHandler(async (req, res) => {
  const channel = (req.query.channel || "general").trim();
  const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 200);

  const messages = await Message.find({ workspace: req.workspaceId, channel })
    .sort({ createdAt: -1 })
    .limit(limit)
    .populate("sender", "name email role");

  res.json(messages.reverse());
});

// POST /api/messages   body: { text, channel }
export const sendMessage = asyncHandler(async (req, res) => {
  const text = req.body.text?.trim();
  const channel = (req.body.channel || "general").trim();
  if (!text) throw new HttpError(400, "Message text is required");
  if (text.length > 2000) throw new HttpError(400, "Message must be 2000 characters or less");

  const msg = await Message.create({
    workspace: req.workspaceId,
    channel,
    sender: req.user._id,
    text,
  });

  const risk = await applyRiskAnalysis({
    workspaceId: req.workspaceId,
    sender: req.user,
    msg,
    req,
  });

  const populated = await populateMessage(msg._id);
  emitToWorkspace(req, "chat:message", populated);

  res.status(201).json({ message: populated, risk });
});

// PATCH /api/messages/:id   body: { text }
export const editMessage = asyncHandler(async (req, res) => {
  const text = req.body.text?.trim();
  if (!text) throw new HttpError(400, "Message text is required");
  if (text.length > 2000) throw new HttpError(400, "Message must be 2000 characters or less");

  const msg = await Message.findOne({ _id: req.params.id, workspace: req.workspaceId });
  if (!msg) throw new HttpError(404, "Message not found");

  if (String(msg.sender) !== String(req.user._id)) {
    throw new HttpError(403, "You can only edit your own messages");
  }

  let risk = { status: "none" };
  if (text !== msg.text) {
    msg.text = text;
    msg.editedAt = new Date();
    await msg.save();

    risk = await applyRiskAnalysis({
      workspaceId: req.workspaceId,
      sender: req.user,
      msg,
      req,
    });

    await logAction({
      workspace: req.workspaceId,
      actorKind: "human",
      actorUser: req.user._id,
      action: "message.edited",
      entityType: "Message",
      entityId: msg._id,
      message: `${req.user.name} edited a message in #${msg.channel}`,
      meta: { channel: msg.channel },
    });
  }

  const populated = await populateMessage(msg._id);
  emitToWorkspace(req, "chat:message:updated", populated);

  res.json({ message: populated, risk });
});

// DELETE /api/messages/:id
export const deleteMessage = asyncHandler(async (req, res) => {
  const msg = await Message.findOne({ _id: req.params.id, workspace: req.workspaceId });
  if (!msg) throw new HttpError(404, "Message not found");

  const isOwner = String(msg.sender) === String(req.user._id);
  const isAdmin = req.user.role === "admin";
  if (!isOwner && !isAdmin) {
    throw new HttpError(403, "Only the sender or an Admin can delete this message");
  }

  const deletedId = String(msg._id);
  const channel = msg.channel;
  await msg.deleteOne();

  await logAction({
    workspace: req.workspaceId,
    actorKind: "human",
    actorUser: req.user._id,
    action: "message.deleted",
    entityType: "Message",
    entityId: msg._id,
    message: `${req.user.name} deleted a message in #${channel}`,
    meta: { channel },
  });

  emitToWorkspace(req, "chat:message:deleted", { _id: deletedId, channel });

  res.json({ deletedId });
});

// POST /api/messages/:id/reactions   body: { emoji }
export const toggleReaction = asyncHandler(async (req, res) => {
  const emoji = typeof req.body.emoji === "string" ? req.body.emoji.trim() : "";
  if (!emoji || emoji.length > 16) {
    throw new HttpError(400, "Valid reaction emoji is required");
  }

  const msg = await Message.findOne({ _id: req.params.id, workspace: req.workspaceId });
  if (!msg) throw new HttpError(404, "Message not found");

  const userIdStr = String(req.user._id);
  const existing = msg.reactions.find((r) => r.emoji === emoji);

  if (!existing) {
    msg.reactions.push({ emoji, users: [req.user._id] });
  } else {
    const hasReacted = existing.users.some((uid) => String(uid) === userIdStr);
    if (hasReacted) {
      existing.users = existing.users.filter((uid) => String(uid) !== userIdStr);
      if (existing.users.length === 0) {
        msg.reactions = msg.reactions.filter((r) => r.emoji !== emoji);
      }
    } else {
      existing.users.push(req.user._id);
    }
  }

  await msg.save();

  const populated = await populateMessage(msg._id);
  emitToWorkspace(req, "chat:message:updated", populated);

  res.json({ message: populated });
});
