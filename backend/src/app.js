import express from "express";
import cors from "cors";
import authRoutes from "./routes/authRoutes.js";
import workspaceRoutes from "./routes/workspaceRoutes.js";
import projectRoutes from "./routes/projectRoutes.js";
import taskRoutes from "./routes/taskRoutes.js";
import approvalRoutes from "./routes/approvalRoutes.js";
import auditRoutes from "./routes/auditRoutes.js";
import messageRoutes from "./routes/messageRoutes.js";
import searchRoutes from "./routes/searchRoutes.js";
import meetingRoutes from "./routes/meetingRoutes.js";
import { notFound, errorHandler } from "./middleware/errorMiddleware.js";
import { securityHeaders } from "./middleware/securityHeaders.js";
import { rateLimit } from "./middleware/rateLimiter.js";
import { getAllowedOrigins } from "./config/env.js";

const app = express();

app.disable("x-powered-by");
// If you deploy behind a reverse proxy (nginx, Render, Heroku...), set TRUST_PROXY=1 so req.ip is the real client IP.
if (process.env.TRUST_PROXY) app.set("trust proxy", Number(process.env.TRUST_PROXY) || process.env.TRUST_PROXY);

app.use(securityHeaders);
// Only the configured frontend origin(s) may call the API from a browser (with HttpOnly auth cookies).
app.use(cors({ origin: getAllowedOrigins(), credentials: true }));
app.use(express.json({ limit: "100kb" }));
app.use("/api", rateLimit({ windowMs: 60 * 1000, max: 300 })); // general safety net per IP

app.get("/api/health", (req, res) => {
  res.json({ status: "ok", message: "Backend is running" });
});

app.use("/api/auth", authRoutes);
app.use("/api/workspaces", workspaceRoutes);
app.use("/api/projects", projectRoutes);
app.use("/api/tasks", taskRoutes);
app.use("/api/approvals", approvalRoutes);
app.use("/api/audit", auditRoutes);
app.use("/api/messages", messageRoutes);
app.use("/api/search", searchRoutes);
app.use("/api/meetings", meetingRoutes);

// These TWO must always stay at the very bottom (after all routes)
app.use(notFound);
app.use(errorHandler);

export default app;
