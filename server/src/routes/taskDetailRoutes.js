import { Router } from "express";
import {
  createChecklistItem,
  createComment,
  createSubtask,
  deleteChecklistItem,
  deleteComment,
  deleteSubtask,
  listComments,
  listSubtasks,
  listTaskActivity,
  updateChecklistItem,
  updateComment,
  updateSubtask,
} from "../controllers/taskDetailController.js";
import {
  createManualTimeEntry,
  listTaskTimeEntries,
  startTaskTimer,
  stopTaskTimer,
} from "../controllers/timeEntryController.js";
import {
  validateChecklistCreate,
  validateChecklistUpdate,
  validateCommentCreate,
  validateCommentUpdate,
  validateSubtaskCreate,
  validateSubtaskUpdate,
} from "../validators/taskDetailValidators.js";
import {
  validateManualTimeEntry,
  validateTimerStart,
} from "../validators/timeEntryValidators.js";

const router = Router({ mergeParams: true });

router.route("/subtasks")
  .get(listSubtasks)
  .post(validateSubtaskCreate, createSubtask);
router.route("/subtasks/:subtaskId")
  .patch(validateSubtaskUpdate, updateSubtask)
  .delete(deleteSubtask);

router.route("/checklist")
  .post(validateChecklistCreate, createChecklistItem);
router.route("/checklist/:itemId")
  .patch(validateChecklistUpdate, updateChecklistItem)
  .delete(deleteChecklistItem);

router.route("/comments")
  .get(listComments)
  .post(validateCommentCreate, createComment);
router.route("/comments/:commentId")
  .patch(validateCommentUpdate, updateComment)
  .delete(deleteComment);

router.get("/activity", listTaskActivity);
router.route("/time")
  .get(listTaskTimeEntries);
router.post("/time/start", validateTimerStart, startTaskTimer);
router.post("/time/manual", validateManualTimeEntry, createManualTimeEntry);
router.post("/time/:entryId/stop", stopTaskTimer);

export default router;
