import api from "./client.js";

export const listMessages = (channel = "general", limit = 100) =>
  api.get("/messages", { params: { channel, limit } }).then((res) => res.data);

export const sendMessage = (text, channel = "general") =>
  api.post("/messages", { text, channel }).then((res) => res.data);

export const editMessage = (id, text) =>
  api.patch(`/messages/${id}`, { text }).then((res) => res.data);

export const deleteMessage = (id) =>
  api.delete(`/messages/${id}`).then((res) => res.data);

export const toggleReaction = (id, emoji) =>
  api.post(`/messages/${id}/reactions`, { emoji }).then((res) => res.data);
