import { Router } from "express";
import {
  createTask,
  deleteTask,
  getTask,
  listTasks,
  updateTask,
} from "../controllers/taskController.js";
import { requireAuth } from "../middleware/authMiddleware.js";
import { validateTaskCreate, validateTaskUpdate } from "../validators/taskValidators.js";
import taskDetailRoutes from "./taskDetailRoutes.js";

const router = Router();

router.use(requireAuth);
router.route("/")
  .get(listTasks)
  .post(validateTaskCreate, createTask);
router.route("/:id")
  .get(getTask)
  .patch(validateTaskUpdate, updateTask)
  .delete(deleteTask);
router.use("/:taskId", taskDetailRoutes);

export default router;
