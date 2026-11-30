import { Router } from "express";
import { semanticSearchTasks } from "../controllers/searchController.js";
import { protect } from "../middleware/authMiddleware.js";
import { requireWorkspace } from "../middleware/roleMiddleware.js";

const router = Router();

router.use(protect, requireWorkspace);
router.get("/", semanticSearchTasks);

export default router;
