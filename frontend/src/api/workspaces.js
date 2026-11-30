import api from "./client.js";

// Every workspace-related backend call lives here, so pages never write URLs by hand.

export const createWorkspace = (name) =>
  api.post("/workspaces", { name }).then((res) => res.data);

export const getMyWorkspace = () =>
  api.get("/workspaces/me").then((res) => res.data);

export const inviteMember = (email, role) =>
  api.post("/workspaces/invite", { email, role }).then((res) => res.data);

export const acceptInvite = (inviteCode) =>
  api.post("/workspaces/accept-invite", { inviteCode }).then((res) => res.data);

export const updateMemberRole = (userId, role) =>
  api.patch(`/workspaces/members/${userId}/role`, { role }).then((res) => res.data);

export const updateMyConnectedApps = (apps) =>
  api.patch("/workspaces/me/apps", apps).then((res) => res.data);
