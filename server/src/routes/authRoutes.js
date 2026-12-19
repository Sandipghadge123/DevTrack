import { Router } from "express";
import { getCurrentUser, login, register } from "../controllers/authController.js";
import { requireAuth } from "../middleware/authMiddleware.js";
import { validateLogin, validateRegistration } from "../validators/authValidators.js";

const router = Router();

router.post("/register", validateRegistration, register);
router.post("/login", validateLogin, login);
router.get("/me", requireAuth, getCurrentUser);

export default router;
