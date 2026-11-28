import api from "./client.js";

export const listProjects = () =>
  api.get("/projects").then((res) => res.data);

export const getProject = (id) =>
  api.get(`/projects/${id}`).then((res) => res.data);

export const createProject = (name, description = "") =>
  api.post("/projects", { name, description }).then((res) => res.data);

export const deleteProject = (id) =>
  api.delete(`/projects/${id}`).then((res) => res.data);

export const listTemplates = () =>
  api.get("/projects/templates").then((res) => res.data);

export const createProjectFromTemplate = (payload) =>
  api.post("/projects/from-template", payload).then((res) => res.data);
