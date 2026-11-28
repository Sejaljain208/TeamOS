import api from "./client.js";

export const listMessages = (channel = "general", limit = 100) =>
  api.get("/messages", { params: { channel, limit } }).then((res) => res.data);

export const sendMessage = (text, channel = "general") =>
  api.post("/messages", { text, channel }).then((res) => res.data);
