import api from "./client.js";

export const listTasks = (params = {}) =>
  api.get("/tasks", { params }).then((res) => res.data);

export const getVerificationQueue = () =>
  api.get("/tasks/verification-queue").then((res) => res.data);

export const createTask = (data) =>
  api.post("/tasks", data).then((res) => res.data);

export const updateTask = (taskId, data) =>
  api.patch(`/tasks/${taskId}`, data).then((res) => res.data);

export const moveTaskStatus = (taskId, status) =>
  api.patch(`/tasks/${taskId}/status`, { status }).then((res) => res.data);

export const toggleCriteria = (taskId, index, checked) =>
  api.patch(`/tasks/${taskId}/criteria/${index}`, { checked }).then((res) => res.data);

export const reviewTask = (taskId, decision, comment = "") =>
  api.post(`/tasks/${taskId}/review`, { decision, comment }).then((res) => res.data);

export const reportDelay = (taskId, days, reason = "") =>
  api.post(`/tasks/${taskId}/delay`, { days: Number(days), reason }).then((res) => res.data);
