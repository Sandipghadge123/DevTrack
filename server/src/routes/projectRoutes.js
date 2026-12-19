
import { Router } from "express";

import {
  createProject,
  deleteProject,
  getProject,
  listProjects,
  updateProject,
} from "../controllers/projectController.js";

import { requireAuth } from "../middleware/authMiddleware.js";

import {
  validateProjectCreate,
  validateProjectUpdate,
} from "../validators/projectValidators.js";

const router = Router();

router.use(requireAuth);

router
  .route("/")
  .get(listProjects)
  .post(validateProjectCreate, createProject);

router
  .route("/:id")
  .get(getProject)
  .patch(validateProjectUpdate, updateProject)
  .delete(deleteProject);

export default router;
