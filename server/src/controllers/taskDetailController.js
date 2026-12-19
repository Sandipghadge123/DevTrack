import mongoose from "mongoose";
import Subtask from "../models/Subtask.js";
import TaskActivity from "../models/TaskActivity.js";
import TaskComment from "../models/TaskComment.js";
import { authorizeTask } from "../utils/taskAccess.js";
import { recordTaskActivity } from "../utils/taskActivity.js";

async function authorizedTask(req, res, action = "read") {
  return authorizeTask(req, res, action);
}

function invalidNestedId(res, label) {
  return res.status(400).json({ status: "error", message: `${label} ID is invalid` });
}

export async function listSubtasks(req, res) {
  const task = await authorizedTask(req, res);
  if (!task) return;
  const subtasks = await Subtask.find({ parentTask: task._id, owner: task.owner }).sort({ createdAt: 1 });
  return res.status(200).json({ status: "success", data: { subtasks } });
}

export async function createSubtask(req, res) {
  const task = await authorizedTask(req, res, "update");
  if (!task) return;
  const fields = req.validatedSubtask;
  const subtask = await Subtask.create({
    ...fields,
    completedAt: fields.status === "done" ? new Date() : null,
    parentTask: task._id,
    project: task.project,
    owner: task.owner,
  });
  await recordTaskActivity({
    taskId: task._id,
    ownerId: task.owner,
    actorId: req.user._id,
    action: "subtask.created",
    summary: `Added subtask "${subtask.title}"`,
  });
  return res.status(201).json({ status: "success", data: { subtask } });
}

export async function updateSubtask(req, res) {
  const task = await authorizedTask(req, res, "update");
  if (!task) return;
  if (!mongoose.isObjectIdOrHexString(req.params.subtaskId)) return invalidNestedId(res, "Subtask");

  const subtask = await Subtask.findOne({
    _id: req.params.subtaskId,
    parentTask: task._id,
    owner: task.owner,
  });
  if (!subtask) {
    return res.status(404).json({ status: "error", message: "Subtask not found" });
  }

  const previousStatus = subtask.status;
  Object.assign(subtask, req.validatedSubtask);
  if (req.validatedSubtask.status === "done" && previousStatus !== "done") {
    subtask.completedAt = new Date();
  } else if (req.validatedSubtask.status && req.validatedSubtask.status !== "done") {
    subtask.completedAt = null;
  }
  await subtask.save();
  await recordTaskActivity({
    taskId: task._id,
    ownerId: task.owner,
    actorId: req.user._id,
    action: "subtask.updated",
    summary: `Updated subtask "${subtask.title}"`,
    details: req.validatedSubtask,
  });
  return res.status(200).json({ status: "success", data: { subtask } });
}

export async function deleteSubtask(req, res) {
  const task = await authorizedTask(req, res, "update");
  if (!task) return;
  if (!mongoose.isObjectIdOrHexString(req.params.subtaskId)) return invalidNestedId(res, "Subtask");

  const subtask = await Subtask.findOneAndDelete({
    _id: req.params.subtaskId,
    parentTask: task._id,
    owner: task.owner,
  });
  if (!subtask) {
    return res.status(404).json({ status: "error", message: "Subtask not found" });
  }
  await recordTaskActivity({
    taskId: task._id,
    ownerId: task.owner,
    actorId: req.user._id,
    action: "subtask.deleted",
    summary: `Removed subtask "${subtask.title}"`,
  });
  return res.status(200).json({ status: "success", message: "Subtask deleted" });
}

export async function createChecklistItem(req, res) {
  const task = await authorizedTask(req, res, "update");
  if (!task) return;
  task.checklist.push(req.validatedChecklistItem);
  await task.save();
  const item = task.checklist.at(-1);
  await recordTaskActivity({
    taskId: task._id,
    ownerId: task.owner,
    actorId: req.user._id,
    action: "checklist.created",
    summary: `Added checklist item "${item.title}"`,
  });
  return res.status(201).json({
    status: "success",
    data: { item, checklistProgress: task.checklistProgress },
  });
}

export async function updateChecklistItem(req, res) {
  const task = await authorizedTask(req, res, "update");
  if (!task) return;
  if (!mongoose.isObjectIdOrHexString(req.params.itemId)) return invalidNestedId(res, "Checklist item");

  const item = task.checklist.id(req.params.itemId);
  if (!item) {
    return res.status(404).json({ status: "error", message: "Checklist item not found" });
  }
  Object.assign(item, req.validatedChecklistItem);
  await task.save();
  await recordTaskActivity({
    taskId: task._id,
    ownerId: task.owner,
    actorId: req.user._id,
    action: item.completed ? "checklist.completed" : "checklist.updated",
    summary: item.completed
      ? `Completed checklist item "${item.title}"`
      : `Updated checklist item "${item.title}"`,
    details: req.validatedChecklistItem,
  });
  return res.status(200).json({
    status: "success",
    data: { item, checklistProgress: task.checklistProgress },
  });
}

export async function deleteChecklistItem(req, res) {
  const task = await authorizedTask(req, res, "update");
  if (!task) return;
  if (!mongoose.isObjectIdOrHexString(req.params.itemId)) return invalidNestedId(res, "Checklist item");

  const item = task.checklist.id(req.params.itemId);
  if (!item) {
    return res.status(404).json({ status: "error", message: "Checklist item not found" });
  }
  const title = item.title;
  item.deleteOne();
  await task.save();
  await recordTaskActivity({
    taskId: task._id,
    ownerId: task.owner,
    actorId: req.user._id,
    action: "checklist.deleted",
    summary: `Removed checklist item "${title}"`,
  });
  return res.status(200).json({
    status: "success",
    data: { checklistProgress: task.checklistProgress },
  });
}

export async function listComments(req, res) {
  const task = await authorizedTask(req, res);
  if (!task) return;
  const comments = await TaskComment.find({ task: task._id, owner: task.owner })
    .sort({ createdAt: 1 })
    .populate("author", "name");
  return res.status(200).json({ status: "success", data: { comments } });
}

export async function createComment(req, res) {
  const task = await authorizedTask(req, res, "update");
  if (!task) return;
  const comment = await TaskComment.create({
    ...req.validatedComment,
    task: task._id,
    owner: task.owner,
    author: req.user._id,
  });
  await recordTaskActivity({
    taskId: task._id,
    ownerId: task.owner,
    actorId: req.user._id,
    action: "comment.created",
    summary: "Added a comment",
  });
  await comment.populate("author", "name");
  return res.status(201).json({ status: "success", data: { comment } });
}

export async function updateComment(req, res) {
  const task = await authorizedTask(req, res, "update");
  if (!task) return;
  if (!mongoose.isObjectIdOrHexString(req.params.commentId)) return invalidNestedId(res, "Comment");

  const comment = await TaskComment.findOne({
    _id: req.params.commentId,
    task: task._id,
    owner: task.owner,
  });
  if (!comment) {
    return res.status(404).json({ status: "error", message: "Comment not found" });
  }
  if (!comment.author.equals(req.user._id)) {
    return res.status(403).json({ status: "error", message: "You can only edit your own comments" });
  }

  comment.body = req.validatedComment.body;
  await comment.save();
  await recordTaskActivity({
    taskId: task._id,
    ownerId: task.owner,
    actorId: req.user._id,
    action: "comment.updated",
    summary: "Edited a comment",
  });
  await comment.populate("author", "name");
  return res.status(200).json({ status: "success", data: { comment } });
}

export async function deleteComment(req, res) {
  const task = await authorizedTask(req, res, "update");
  if (!task) return;
  if (!mongoose.isObjectIdOrHexString(req.params.commentId)) return invalidNestedId(res, "Comment");

  const comment = await TaskComment.findOne({
    _id: req.params.commentId,
    task: task._id,
    owner: task.owner,
  });
  if (!comment) {
    return res.status(404).json({ status: "error", message: "Comment not found" });
  }
  if (!comment.author.equals(req.user._id)) {
    return res.status(403).json({ status: "error", message: "You can only delete your own comments" });
  }

  await comment.deleteOne();
  await recordTaskActivity({
    taskId: task._id,
    ownerId: task.owner,
    actorId: req.user._id,
    action: "comment.deleted",
    summary: "Deleted a comment",
  });
  return res.status(200).json({ status: "success", message: "Comment deleted" });
}

export async function listTaskActivity(req, res) {
  const task = await authorizedTask(req, res);
  if (!task) return;
  const activity = await TaskActivity.find({ task: task._id, owner: task.owner })
    .sort({ createdAt: 1 })
    .populate("actor", "name");
  return res.status(200).json({ status: "success", data: { activity } });
}
