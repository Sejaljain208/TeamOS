import axios from "axios";

// One axios instance for the whole frontend. Authentication uses HttpOnly cookies.
const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://localhost:5000/api",
  withCredentials: true,
});

// Runs AFTER every response: a 401 on a protected call means the session expired or is invalid.
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const url = error.config?.url || "";
    const isAuthCheck =
      url.includes("/auth/me") ||
      url.includes("/auth/login") ||
      url.includes("/auth/register") ||
      url.includes("/auth/logout");
    if (error.response?.status === 401 && !isAuthCheck) {
      window.dispatchEvent(new Event("auth:expired"));
    }
    return Promise.reject(error);
  }
);

// Extracts a message that is safe and useful to show to the user.
export const getErrorMessage = (error) =>
  error.response?.data?.message ||
  (error.request ? "Unable to reach the server. Please check that the backend is running." : error.message);

export default api;
