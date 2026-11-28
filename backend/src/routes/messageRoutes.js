import { Router } from "express";
import { listMessages, sendMessage } from "../controllers/messageController.js";
import { protect } from "../middleware/authMiddleware.js";
import { requireWorkspace } from "../middleware/roleMiddleware.js";
import { rateLimit } from "../middleware/rateLimiter.js";

const router = Router();

router.use(protect, requireWorkspace);

router.get("/", listMessages);
router.post(
  "/",
  rateLimit({
    windowMs: 60 * 1000,
    max: 30,
    message: "You are sending messages too fast",
    keyGenerator: (req) => String(req.user._id),
  }),
  sendMessage
);

export default router;
