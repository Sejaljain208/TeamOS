import AuditLog from "../models/AuditLog.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const readLimit = (req) => Math.min(Math.max(Number(req.query.limit) || 50, 1), 200);

const withNames = (query) =>
  query.populate("actor.user", "name role").populate("onBehalfOf", "name");

// GET /api/audit   (admin only: the whole workspace)
export const listAudit = asyncHandler(async (req, res) => {
  const logs = await withNames(
    AuditLog.find({ workspace: req.workspaceId }).sort({ createdAt: -1 }).limit(readLimit(req))
  );
  res.json(logs);
});

// GET /api/audit/mine   (everyone: own activity only)
export const myAudit = asyncHandler(async (req, res) => {
  const logs = await withNames(
    AuditLog.find({ workspace: req.workspaceId, "actor.user": req.user._id })
      .sort({ createdAt: -1 })
      .limit(readLimit(req))
  );
  res.json(logs);
});
