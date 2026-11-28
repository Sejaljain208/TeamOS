import { Router } from "express";
import { listAudit, myAudit } from "../controllers/auditController.js";
import { protect } from "../middleware/authMiddleware.js";
import { requireWorkspace, authorize } from "../middleware/roleMiddleware.js";

const router = Router();

router.use(protect, requireWorkspace);

router.get("/", authorize("admin"), listAudit);
router.get("/mine", myAudit);

export default router;
