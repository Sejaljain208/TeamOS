import { Router } from "express";
import multer from "multer";
import { extractMeeting } from "../controllers/meetingController.js";
import { protect } from "../middleware/authMiddleware.js";
import { requireWorkspace } from "../middleware/roleMiddleware.js";
import { uploadToSupabase } from "../utils/supabase.js";

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
});

const router = Router();

router.use(protect, requireWorkspace);
router.post("/extract", upload.single("audio"), extractMeeting);

export default router;
