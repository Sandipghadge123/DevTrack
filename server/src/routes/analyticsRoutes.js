import { Router } from "express";
import { getAnalyticsOverview } from "../controllers/analyticsController.js";
import { requireAuth } from "../middleware/authMiddleware.js";
import { validateAnalyticsRange } from "../validators/analyticsValidators.js";

const router = Router();

router.get("/overview", requireAuth, validateAnalyticsRange, getAnalyticsOverview);

export default router;
