import Approval from "../models/Approval.js";
import { applyApproval, revertApprovalChanges } from "../services/approvalService.js";
import { logAction } from "../services/auditService.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { HttpError } from "../utils/HttpError.js";

const loadApproval = async (req) => {
  const approval = await Approval.findOne({ _id: req.params.id, workspace: req.workspaceId });
  if (!approval) throw new HttpError(404, "Approval not found");
  return approval;
};

// GET /api/approvals?status=pending
export const listApprovals = asyncHandler(async (req, res) => {
  const status = req.query.status || "pending";
  const approvals = await Approval.find({ workspace: req.workspaceId, status })
    .sort({ createdAt: -1 })
    .populate("proposedBy.user", "name");
  res.json(approvals);
});

// GET /api/approvals/:id
export const getApproval = asyncHandler(async (req, res) => {
  const approval = await loadApproval(req);
  res.json(approval);
});

// Atomically moves an approval out of "pending". Only ONE request can win this update, so two admins
// clicking at the same time can never apply the same proposal twice.
const claimDecision = async (req, status) => {
  const claimed = await Approval.findOneAndUpdate(
    { _id: req.params.id, workspace: req.workspaceId, status: "pending" },
    {
      status,
      decidedBy: req.user._id,
      decidedAt: new Date(),
      decisionNote: req.body?.note || "",
    },
    { returnDocument: "after" }
  );
  if (claimed) return claimed;

  // Nothing was claimed: either it does not exist in this workspace, or someone already decided it.
  const existing = await loadApproval(req);
  throw new HttpError(409, `Already ${existing.status}`);
};

// POST /api/approvals/:id/approve   (admin only)
export const approve = asyncHandler(async (req, res) => {
  const approval = await claimDecision(req, "approved");

  let result;
  try {
    result = await applyApproval(approval); // the real change happens here
  } catch (err) {
    // The change failed, so revert any task updates and put the proposal back to "pending".
    await revertApprovalChanges(approval).catch(() => {});
    await Approval.updateOne(
      { _id: approval._id },
      { status: "pending", decidedBy: null, decidedAt: null, decisionNote: "" }
    );
    throw err;
  }

  await logAction({
    workspace: req.workspaceId,
    actorKind: "human",
    actorUser: req.user._id,
    onBehalfOf: approval.proposedBy.user,
    action: "approval.approved",
    entityType: "Approval",
    entityId: approval._id,
    message: `${req.user.name} approved a ${approval.proposedBy.kind} proposal: ${approval.title}`,
    meta: { proposedBy: approval.proposedBy.kind, result },
  });
  res.json({ approval, result });
});

// POST /api/approvals/:id/reject   (admin only)
export const reject = asyncHandler(async (req, res) => {
  const approval = await claimDecision(req, "rejected");

  await logAction({
    workspace: req.workspaceId,
    actorUser: req.user._id,
    onBehalfOf: approval.proposedBy.user,
    action: "approval.rejected",
    entityType: "Approval",
    entityId: approval._id,
    message: `${req.user.name} rejected a ${approval.proposedBy.kind} proposal: ${approval.title}`,
  });
  res.json(approval);
});
