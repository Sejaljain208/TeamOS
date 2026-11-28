import api from "./client.js";

export const listAudit = (limit = 100) =>
  api.get("/audit", { params: { limit } }).then((res) => res.data);

export const listMyAudit = (limit = 100) =>
  api.get("/audit/mine", { params: { limit } }).then((res) => res.data);