import Message from "../models/Message.js";
import { analyzeChatMessage } from "../services/chatRiskService.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { HttpError } from "../utils/HttpError.js";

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

  const msg = await Message.create({
    workspace: req.workspaceId,
    channel,
    sender: req.user._id,
    text,
  });

  const risk = await analyzeChatMessage({
    workspaceId: req.workspaceId,
    sender: req.user,
    message: msg,
  });

  if (risk.status === "risk_created") {
    msg.meta = {
      riskApprovalId: risk.approval._id,
      riskTitle: risk.approval.title,
      affectedCount: risk.affectedCount,
    };
    await msg.save();
  } else if (risk.status === "injection_blocked") {
    msg.meta = {
      promptInjectionBlocked: true,
      reason: risk.reason,
    };
    await msg.save();
  }

  const populated = await Message.findById(msg._id).populate("sender", "name email role");

  // Broadcast live to everyone in the same workspace room
  const io = req.app.get("io");
  if (io) {
    const room = `workspace:${String(req.workspaceId)}`;
    io.to(room).emit("chat:message", populated);
    if (risk.status === "risk_created") {
      io.to(room).emit("risk:alert", risk.approval);
    }
  }

  res.status(201).json({ message: populated, risk });
});
