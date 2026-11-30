import api from "./client.js";

export const extractMeetingActions = (formData) =>
  api
    .post("/meetings/extract", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    })
    .then((res) => res.data);
