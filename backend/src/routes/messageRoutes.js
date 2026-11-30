import { Router } from "express";
import {
  deleteMessage,
  editMessage,
  listMessages,
  sendMessage,
  toggleReaction,
} from "../controllers/messageController.js";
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
router.patch("/:id", editMessage);
router.delete("/:id", deleteMessage);
router.post("/:id/reactions", toggleReaction);

export default router;
