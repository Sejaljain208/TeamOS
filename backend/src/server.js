import "dotenv/config";
import http from "http";
import { Server } from "socket.io";
import jwt from "jsonwebtoken";
import app from "./app.js";
import { connectDB } from "./config/db.js";
import { assertEnv, getAllowedOrigins } from "./config/env.js";
import { AUTH_COOKIE_NAME, parseCookies } from "./utils/cookies.js";
import User from "./models/User.js";

assertEnv(); // stop early with a clear message if .env is incomplete

const PORT = process.env.PORT || 5000;

// Track online users per workspace: Map<workspaceId, Map<userId, { _id, name, role, sockets: Set }>>
const presenceByWorkspace = new Map();

const getOnlineList = (workspaceId) => {
  const wsMap = presenceByWorkspace.get(workspaceId);
  if (!wsMap) return [];
  return Array.from(wsMap.values()).map(({ _id, name, role }) => ({ _id, name, role }));
};

const start = async () => {
  await connectDB();

  const httpServer = http.createServer(app);
  const io = new Server(httpServer, {
    cors: { origin: getAllowedOrigins(), credentials: true },
  });

  app.set("io", io);

  // Authenticate every WebSocket connection using the HttpOnly JWT cookie (or handshake auth fallback)
  io.use(async (socket, next) => {
    try {
      const cookies = parseCookies(socket.handshake.headers?.cookie);
      const token = cookies[AUTH_COOKIE_NAME] || socket.handshake.auth?.token;
      if (!token) return next(new Error("Not logged in"));
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.id).select("name email role workspace");
      if (!user || !user.workspace) return next(new Error("Workspace required"));
      socket.user = user;
      next();
    } catch {
      next(new Error("Invalid or expired token"));
    }
  });

  io.on("connection", (socket) => {
    const wsId = String(socket.user.workspace);
    const userId = String(socket.user._id);
    const room = `workspace:${wsId}`;

    socket.join(room);

    if (!presenceByWorkspace.has(wsId)) presenceByWorkspace.set(wsId, new Map());
    const wsMap = presenceByWorkspace.get(wsId);
    if (!wsMap.has(userId)) {
      wsMap.set(userId, {
        _id: userId,
        name: socket.user.name,
        role: socket.user.role,
        sockets: new Set(),
      });
    }
    wsMap.get(userId).sockets.add(socket.id);

    io.to(room).emit("presence:update", getOnlineList(wsId));

    socket.on("disconnect", () => {
      const map = presenceByWorkspace.get(wsId);
      if (map && map.has(userId)) {
        const entry = map.get(userId);
        entry.sockets.delete(socket.id);
        if (entry.sockets.size === 0) map.delete(userId);
      }
      io.to(room).emit("presence:update", getOnlineList(wsId));
    });
  });

httpServer.listen(PORT, "0.0.0.0", () => {
  console.log(`Server + Socket.io running on port ${PORT}`);
});
};

start();
