import { Router } from "express";
import {
  createProject,
  listProjects,
  getProject,
  deleteProject,
  listTemplates,
  createProjectFromTemplate,
} from "../controllers/projectController.js";
import { protect } from "../middleware/authMiddleware.js";
import { requireWorkspace, authorize } from "../middleware/roleMiddleware.js";

const router = Router();

router.use(protect, requireWorkspace);

router.post("/", authorize("admin"), createProject);
router.get("/", listProjects);
// Fixed paths must be declared BEFORE "/:id", otherwise "templates" is treated as an id.
router.get("/templates", listTemplates);
router.post("/from-template", authorize("admin"), createProjectFromTemplate);
router.get("/:id", getProject);
router.delete("/:id", authorize("admin"), deleteProject);

export default router;
