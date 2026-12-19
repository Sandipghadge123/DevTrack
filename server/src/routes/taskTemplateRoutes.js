import { Router } from "express";
import {
  createTaskFromTemplate,
  createTaskTemplate,
  deleteTaskTemplate,
  getTaskTemplate,
  listTaskTemplates,
  updateTaskTemplate,
} from "../controllers/taskTemplateController.js";
import { requireAuth } from "../middleware/authMiddleware.js";
import {
  validateTemplateCreate,
  validateTemplateTaskCreate,
  validateTemplateUpdate,
} from "../validators/taskTemplateValidators.js";

const router = Router();

router.use(requireAuth);
router.route("/")
  .get(listTaskTemplates)
  .post(validateTemplateCreate, createTaskTemplate);
router.post("/:templateId/tasks", validateTemplateTaskCreate, createTaskFromTemplate);
router.route("/:templateId")
  .get(getTaskTemplate)
  .patch(validateTemplateUpdate, updateTaskTemplate)
  .delete(deleteTaskTemplate);

export default router;
