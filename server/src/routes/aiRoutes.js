import { Router } from "express";
import { chat, confirmCreate, status, suggestions } from "../controllers/aiController.js";
import { requireAuth } from "../middleware/authMiddleware.js";

const router = Router();
router.use(requireAuth);
router.get("/status", status);
router.post("/chat", chat);
router.post("/suggestions", suggestions);
router.post("/confirm-create", confirmCreate);

export default router;
