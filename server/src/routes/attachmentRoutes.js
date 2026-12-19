import { Router } from "express";
import {
  createAttachment,
  deleteAttachment,
  downloadAttachment,
  listAttachments,
} from "../controllers/attachmentController.js";
import { requireAuth } from "../middleware/authMiddleware.js";
import { receiveAttachment } from "../utils/privateStorage.js";

const router = Router();

router.use(requireAuth);
router.get("/:taskId/attachments", listAttachments);
router.post("/:taskId/attachments", receiveAttachment, createAttachment);
router.get("/:taskId/attachments/:attachmentId", downloadAttachment);
router.delete("/:taskId/attachments/:attachmentId", deleteAttachment);

export default router;
