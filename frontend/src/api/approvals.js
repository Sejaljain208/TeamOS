import api from "./client.js";

export const listApprovals = (status = "pending") =>
  api.get("/approvals", { params: { status } }).then((res) => res.data);

export const approveProposal = (id, note = "") =>
  api.post(`/approvals/${id}/approve`, { note }).then((res) => res.data);

export const rejectProposal = (id, note = "") =>
  api.post(`/approvals/${id}/reject`, { note }).then((res) => res.data);
