import { Router } from "express";
import { listApprovals, getApproval, approve, reject } from "../controllers/approvalController.js";
import { protect } from "../middleware/authMiddleware.js";
import { requireWorkspace, authorize } from "../middleware/roleMiddleware.js";

const router = Router();

router.use(protect, requireWorkspace);

router.get("/", authorize("admin", "reviewer"), listApprovals);
router.get("/:id", authorize("admin", "reviewer"), getApproval);
router.post("/:id/approve", authorize("admin"), approve); // only an admin makes the decision
router.post("/:id/reject", authorize("admin"), reject);

export default router;
