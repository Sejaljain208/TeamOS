import { Router } from "express";
import {
  createWorkspace,
  getMyWorkspace,
  inviteMember,
  acceptInvite,
  updateMemberRole,
  updateMyConnectedApps,
} from "../controllers/workspaceController.js";
import { protect } from "../middleware/authMiddleware.js";
import { requireWorkspace, authorize } from "../middleware/roleMiddleware.js";

const router = Router();

router.use(protect); // every route in this file requires login

router.post("/", createWorkspace); // the user has no workspace yet, so requireWorkspace is not used here
router.post("/accept-invite", acceptInvite);
router.get("/me", requireWorkspace, getMyWorkspace);
router.patch("/me/apps", requireWorkspace, updateMyConnectedApps);
router.post("/invite", requireWorkspace, authorize("admin"), inviteMember);
router.patch("/members/:userId/role", requireWorkspace, authorize("admin"), updateMemberRole);

export default router;
