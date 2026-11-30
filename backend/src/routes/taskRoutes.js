import { Router } from "express";
import {
  createTask,
  listTasks,
  myTasks,
  getVerificationQueue,
  getTask,
  updateTask,
  moveStatus,
  toggleCriteria,
  reviewTask,
  reportDelay,
} from "../controllers/taskController.js";
import { protect } from "../middleware/authMiddleware.js";
import { requireWorkspace, authorize } from "../middleware/roleMiddleware.js";

const router = Router();

router.use(protect, requireWorkspace);

router.post("/", authorize("admin", "reviewer"), createTask);
router.get("/", listTasks);
router.get("/mine", myTasks); // "/mine" must be declared BEFORE "/:id"
router.get("/verification-queue", authorize("admin", "reviewer"), getVerificationQueue);
router.get("/:id", getTask);
router.patch("/:id", authorize("admin", "reviewer"), updateTask);
router.patch("/:id/status", moveStatus);
router.patch("/:id/criteria/:index", toggleCriteria);
router.post("/:id/review", authorize("admin", "reviewer"), reviewTask);
router.post("/:id/delay", reportDelay);

export default router;
