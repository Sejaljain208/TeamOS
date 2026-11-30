import User from "../models/User.js";
import Workspace from "../models/Workspace.js";
import Invite from "../models/Invite.js";
import crypto from "crypto";
import { logAction } from "../services/auditService.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { HttpError } from "../utils/HttpError.js";

// An admin can only assign these two roles. The "admin" role goes only to the person who creates the workspace.
const ASSIGNABLE_ROLES = ["reviewer", "member"];

// POST /api/workspaces  -> a manager creates the workspace for their company
export const createWorkspace = asyncHandler(async (req, res) => {
  const name = req.body.name?.trim();
  if (!name) throw new HttpError(400, "Workspace name is required");
  if (req.user.workspace) throw new HttpError(409, "You already belong to a workspace");

  const workspace = await Workspace.create({ name, owner: req.user._id });

  // The creator becomes the admin
  await User.updateOne({ _id: req.user._id }, { role: "admin", workspace: workspace._id });
  const user = await User.findById(req.user._id);

  await logAction({
    workspace: workspace._id,
    actorUser: user._id,
    action: "workspace.created",
    entityType: "Workspace",
    entityId: workspace._id,
    message: `${user.name} created workspace "${workspace.name}"`,
  });

  res.status(201).json({
    workspace,
    user: { _id: user._id, name: user.name, email: user.email, role: user.role, workspace: user.workspace },
  });
});

// GET /api/workspaces/me  -> my workspace, its members and pending invites
export const getMyWorkspace = asyncHandler(async (req, res) => {
  const workspace = await Workspace.findById(req.workspaceId);
  const members = await User.find({ workspace: req.workspaceId }).select(
    "name email role connectedApps createdAt"
  );
  // Only admins may see invite codes; everyone else just sees who is pending.
  const inviteFields = req.user.role === "admin" ? "email role token" : "email role";
  const pendingInvites = await Invite.find({ workspace: req.workspaceId, status: "pending" }).select(inviteFields);
  res.json({ workspace, members, pendingInvites });
});

const sanitizePlatformValue = (val, maxLen = 200) => {
  const clean = String(val || "").trim().slice(0, maxLen);
  if (/^javascript:/i.test(clean)) return "";
  return clean;
};

// PATCH /api/workspaces/me/apps  -> logged-in user saves/updates their own connected coding platforms
export const updateMyConnectedApps = asyncHandler(async (req, res) => {
  const connectedApps = {
    github: sanitizePlatformValue(req.body.github),
    gitlab: sanitizePlatformValue(req.body.gitlab),
    figma: sanitizePlatformValue(req.body.figma),
    leetcode: sanitizePlatformValue(req.body.leetcode),
    portfolio: sanitizePlatformValue(req.body.portfolio, 250),
  };

  const updated = await User.findOneAndUpdate(
    { _id: req.user._id, workspace: req.workspaceId },
    { connectedApps },
    { returnDocument: "after" }
  ).select("name email role connectedApps");

  await logAction({
    workspace: req.workspaceId,
    actorUser: req.user._id,
    action: "member.apps_updated",
    entityType: "User",
    entityId: req.user._id,
    message: `${req.user.name} updated connected coding platforms`,
  });

  res.json({ connectedApps: updated.connectedApps, user: updated });
});

// POST /api/workspaces/invite  -> an admin invites someone by email with a secret invite code
export const inviteMember = asyncHandler(async (req, res) => {
  const email = req.body.email?.toLowerCase().trim();
  const role = req.body.role || "member";

  if (!email) throw new HttpError(400, "Email is required");
  if (!ASSIGNABLE_ROLES.includes(role)) throw new HttpError(400, "Role must be reviewer or member");

  const existing = await User.findOne({ email });
  if (existing?.workspace) {
    throw new HttpError(409, "This user already belongs to a workspace");
  }

  // Always issue a secret invite code instead of matching on unverified email alone.
  // The invitee must present this code (during registration or via accept-invite) to join.
  const token = crypto.randomBytes(12).toString("hex");
  await Invite.updateOne(
    { workspace: req.workspaceId, email },
    { role, invitedBy: req.user._id, status: "pending", token },
    { upsert: true }
  );
  await logAction({
    workspace: req.workspaceId,
    actorUser: req.user._id,
    action: "member.invited",
    message: `${req.user.name} invited ${email} as ${role}`,
  });
  res.status(201).json({
    message: `Invite saved. Send ${email} their invite code so they can join as ${role}`,
    inviteCode: token,
    email,
    role,
  });
});

// POST /api/workspaces/accept-invite  -> logged-in user joins using their email + invite code
export const acceptInvite = asyncHandler(async (req, res) => {
  const inviteCode = String(req.body.inviteCode || "").trim();
  if (!inviteCode) throw new HttpError(400, "Invite code is required");
  if (req.user.workspace) throw new HttpError(409, "You already belong to a workspace");

  const email = req.user.email.toLowerCase().trim();
  const invite = await Invite.findOneAndUpdate(
    { email, token: inviteCode, status: "pending" },
    { status: "accepted" }
  );
  if (!invite) {
    throw new HttpError(400, "Invalid or already used invite code for your email");
  }

  await User.updateOne({ _id: req.user._id }, { workspace: invite.workspace, role: invite.role });
  const user = await User.findById(req.user._id);

  await logAction({
    workspace: invite.workspace,
    actorUser: user._id,
    action: "member.added",
    entityType: "User",
    entityId: user._id,
    message: `${user.name} accepted an invite and joined as ${invite.role}`,
  });

  res.json({
    message: `Joined workspace as ${invite.role}`,
    user: { _id: user._id, name: user.name, email: user.email, role: user.role, workspace: user.workspace },
  });
});

// PATCH /api/workspaces/members/:userId/role  -> an admin changes someone's role
export const updateMemberRole = asyncHandler(async (req, res) => {
  const { role } = req.body;
  if (!ASSIGNABLE_ROLES.includes(role)) throw new HttpError(400, "Role must be reviewer or member");

  const target = await User.findOne({ _id: req.params.userId, workspace: req.workspaceId });
  if (!target) throw new HttpError(404, "Member not found in your workspace");
  if (target.role === "admin") throw new HttpError(403, "An admin's role cannot be changed");

  await User.updateOne({ _id: target._id }, { role });
  await logAction({
    workspace: req.workspaceId,
    actorUser: req.user._id,
    action: "member.role_changed",
    entityType: "User",
    entityId: target._id,
    message: `${req.user.name} changed ${target.name}'s role from ${target.role} to ${role}`,
  });
  res.json({ message: `${target.name} is now ${role}` });
});
