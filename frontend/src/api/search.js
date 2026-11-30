import api from "./client.js";

export const semanticSearch = (q) =>
  api.get("/search", { params: { q } }).then((res) => res.data);
