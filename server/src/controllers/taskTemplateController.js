import mongoose from "mongoose";
import Project from "../models/Project.js";
import Task from "../models/Task.js";
import TaskTemplate from "../models/TaskTemplate.js";
import { recordTaskActivity } from "../utils/taskActivity.js";

async function findOwnedTemplate(templateId, owner, res) {
  if (!mongoose.isObjectIdOrHexString(templateId)) {
    res.status(400).json({ status: "error", message: "Task template ID is invalid" });
    return null;
  }
  const template = await TaskTemplate.findOne({ _id: templateId, owner });
  if (!template) {
    res.status(404).json({ status: "error", message: "Task template not found" });
    return null;
  }
  return template;
}

function handleDuplicateName(res) {
  return res.status(409).json({ status: "error", message: "A template with this name already exists" });
}

export async function listTaskTemplates(req, res) {
  const templates = await TaskTemplate.find({ owner: req.user._id }).sort({ name: 1 });
  return res.status(200).json({ status: "success", data: { templates } });
}

export async function createTaskTemplate(req, res) {
  try {
    const template = await TaskTemplate.create({
      ...req.validatedTemplate,
      owner: req.user._id,
    });
    return res.status(201).json({ status: "success", data: { template } });
  } catch (error) {
    if (error.code === 11000) return handleDuplicateName(res);
    throw error;
  }
}

export async function getTaskTemplate(req, res) {
  const template = await findOwnedTemplate(req.params.templateId, req.user._id, res);
  if (!template) return;
  return res.status(200).json({ status: "success", data: { template } });
}

export async function updateTaskTemplate(req, res) {
  const template = await findOwnedTemplate(req.params.templateId, req.user._id, res);
  if (!template) return;
  Object.assign(template, req.validatedTemplate);
  try {
    await template.save();
  } catch (error) {
    if (error.code === 11000) return handleDuplicateName(res);
    throw error;
  }
  return res.status(200).json({ status: "success", data: { template } });
}

export async function deleteTaskTemplate(req, res) {
  if (!mongoose.isObjectIdOrHexString(req.params.templateId)) {
    return res.status(400).json({ status: "error", message: "Task template ID is invalid" });
  }
  const template = await TaskTemplate.findOneAndDelete({
    _id: req.params.templateId,
    owner: req.user._id,
  });
  if (!template) {
    return res.status(404).json({ status: "error", message: "Task template not found" });
  }
  return res.status(200).json({ status: "success", message: "Task template deleted" });
}

export async function createTaskFromTemplate(req, res) {
  const template = await findOwnedTemplate(req.params.templateId, req.user._id, res);
  if (!template) return;

  const project = await Project.findOne({
    _id: req.validatedTemplateTask.projectId,
    owner: req.user._id,
  });
  if (!project) {
    return res.status(404).json({ status: "error", message: "Project not found" });
  }

  const task = await Task.create({
    title: template.title,
    description: template.description,
    priority: template.priority,
    estimatedMinutes: template.estimatedMinutes,
    recurrence: template.recurrence,
    startDate: req.validatedTemplateTask.startDate ?? null,
    dueDate: req.validatedTemplateTask.dueDate ?? null,
    project: project._id,
    owner: req.user._id,
  });
  if (task.recurrence.enabled) {
    task.recurrenceSeries = task._id;
    task.recurrenceNumber = 0;
    await task.save();
  }
  await recordTaskActivity({
    taskId: task._id,
    ownerId: req.user._id,
    actorId: req.user._id,
    action: "task.created",
    summary: `Created task "${task.title}" from a template`,
  });
  return res.status(201).json({ status: "success", data: { task } });
}
