import { io } from "socket.io-client";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000/api";
const SOCKET_URL = API_URL.replace(/\/api\/?$/, "");

export const createWorkspaceSocket = () =>
  io(SOCKET_URL, {
    withCredentials: true,
    transports: ["websocket", "polling"],
  });
