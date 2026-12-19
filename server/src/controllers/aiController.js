import mongoose from "mongoose";
import Project from "../models/Project.js";
import Task from "../models/Task.js";
import Subtask from "../models/Subtask.js";
import { actionAllowed, getWorkspaceRole } from "../utils/taskAccess.js";
import { generateAiResponse, getAiProviderName } from "../ai/providers.js";
import { recordTaskActivity } from "../utils/taskActivity.js";

function validateText(value, max, label) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > max) {
    throw Object.assign(new Error(`${label} is required and must be at most ${max} characters`), { statusCode: 400 });
  }
  return value.trim();
}

async function accessibleProject(projectId, userId, action = "read") {
  if (!mongoose.isValidObjectId(projectId)) return null;
  const project = await Project.findById(projectId);
  if (!project) return null;
  if (!project.workspace) {
    return String(project.owner) === String(userId) ? project : null;
  }
  const role = await getWorkspaceRole(project.workspace, userId);
  if (!role || !actionAllowed(role, action)) return null;
  return project;
}

async function projectContext(projectId, userId) {
  const project = await accessibleProject(projectId, userId);
  if (!project) return null;
  const tasks = await Task.find({ project: project._id }).sort({ updatedAt: -1 }).limit(50);
  return { project, tasks };
}

function aiError(res, error) {
  const status = error.statusCode || 502;
  return res.status(status).json({ status: "error", message: error.message || "AI request failed" });
}

function normalizedSuggestion(item) {
  if (!item || typeof item !== "object") return null;
  const title = typeof item.title === "string" ? item.title.trim().slice(0, 160) : "";
  if (!title) return null;
  return {
    title,
    description: typeof item.description === "string" ? item.description.trim().slice(0, 5000) : "",
    priority: ["low", "medium", "high", "urgent"].includes(item.priority) ? item.priority : "medium",
    subtasks: Array.isArray(item.subtasks)
      ? item.subtasks.filter((value) => typeof value === "string").map((value) => value.trim()).filter(Boolean).slice(0, 20)
      : [],
    checklist: Array.isArray(item.checklist)
      ? item.checklist.filter((value) => typeof value === "string").map((value) => value.trim()).filter(Boolean).slice(0, 20)
      : [],
  };
}

export async function chat(req, res) {
  try {
    const message = validateText(req.body?.message, 4000, "Message");
    const context = await projectContext(req.body?.projectId, req.user._id);
    if (!context) return res.status(404).json({ status: "error", message: "Project not found" });
    const result = await generateAiResponse(message, context);
    return res.status(200).json({ status: "success", data: result });
  } catch (error) {
    return aiError(res, error);
  }
}

export async function suggestions(req, res) {
  try {
    const context = await projectContext(req.body?.projectId, req.user._id);
    if (!context) return res.status(404).json({ status: "error", message: "Project not found" });
    const openTasks = context.tasks.filter((task) => task.status !== "done");
    const doneTasks = context.tasks.filter((task) => task.status === "done");
    const highPriorityOpen = openTasks.filter((task) => ["high", "urgent"].includes(task.priority));
    const provider = getAiProviderName();
    const result = await generateAiResponse(
      `Suggest practical next tasks for this project. Use only the supplied project/task data. Return concise JSON with tasks: [{title,description,priority,subtasks:[...],checklist:[...]}]. Project data: ${JSON.stringify({ name: context.project.name, description: context.project.description, openTaskCount: openTasks.length, completedTaskCount: doneTasks.length, openTasks: openTasks.slice(0, 12).map((task) => task.title) })}`,
      context,
    );
    let suggestions;
    if (provider === "mock") {
      suggestions = [
        {
          title: openTasks.length ? `Plan next step for ${openTasks[0].title}` : `Plan kickoff for ${context.project.name}`,
          description: openTasks.length
            ? `Clarify scope and acceptance criteria for the existing open task "${openTasks[0].title}".`
            : `Define the first actionable milestone for ${context.project.name}.`,
          priority: highPriorityOpen.length ? "high" : "medium",
          subtasks: ["Confirm requirements", "Identify dependencies", "Define acceptance criteria"],
          checklist: ["Requirements confirmed", "Owner assigned", "Ready for review"],
        },
        {
          title: openTasks.length ? `Review progress on ${openTasks[0].title}` : `Create first execution plan for ${context.project.name}`,
          description: openTasks.length
            ? `Break the current open work "${openTasks[0].title}" into reviewable implementation steps.`
            : "Create an execution checklist based on the project description and available project data.",
          priority: highPriorityOpen.length ? "high" : "medium",
          subtasks: ["Prepare implementation", "Run validation", "Update task status"],
          checklist: ["Implementation complete", "Validation complete", "Status updated"],
        },
      ];
    } else {
      try {
        const jsonText = result.text.match(/\{[\s\S]*\}/)?.[0];
        const parsed = jsonText ? JSON.parse(jsonText) : null;
        suggestions = Array.isArray(parsed?.tasks)
          ? parsed.tasks.map(normalizedSuggestion).filter(Boolean)
          : [];
      } catch {
        suggestions = [];
      }
    }
    const facts = {
      taskCount: context.tasks.length,
      openTaskCount: openTasks.length,
      completedTaskCount: doneTasks.length,
      openTaskTitles: openTasks.slice(0, 12).map((task) => task.title),
    };
    return res.status(200).json({
      status: "success",
      data: { ...result, suggestions, facts, suggestionsRequested: true },
    });
  } catch (error) {
    return aiError(res, error);
  }
}

export async function status(req, res) {
  let provider;
  try {
    provider = getAiProviderName();
  } catch (error) {
    return aiError(res, error);
  }
  return res.status(200).json({
    status: "success",
    data: { provider, demo: provider === "mock" },
  });
}

export async function confirmCreate(req, res) {
  try {
    if (req.body?.confirmed !== true) {
      return res.status(400).json({ status: "error", message: "Explicit confirmation is required" });
    }
    const project = await accessibleProject(req.body?.projectId, req.user._id, "create");
    if (!project) return res.status(403).json({ status: "error", message: "You do not have permission to create tasks in this project" });

    const title = validateText(req.body?.task?.title, 200, "Task title");
    const description = typeof req.body?.task?.description === "string"
      ? req.body.task.description.slice(0, 5000)
      : "";
    const priority = ["low", "medium", "high", "urgent"].includes(req.body?.task?.priority)
      ? req.body.task.priority
      : "medium";
    const subtasks = Array.isArray(req.body?.task?.subtasks)
      ? req.body.task.subtasks.slice(0, 20).map((item) => validateText(item, 160, "Subtask title"))
      : [];
    const checklist = Array.isArray(req.body?.task?.checklist)
      ? req.body.task.checklist.slice(0, 20).map((item) => validateText(item, 160, "Checklist title"))
      : [];

    const task = await Task.create({
      title,
      description,
      priority,
      status: "todo",
      checklist: checklist.map((title) => ({ title, completed: false })),
      project: project._id,
      owner: req.user._id,
    });
    try {
      await Promise.all(subtasks.map((subtaskTitle) => Subtask.create({
        title: subtaskTitle,
        parentTask: task._id,
        project: project._id,
        owner: task.owner,
      })));
    } catch (error) {
      await Subtask.deleteMany({ parentTask: task._id });
      await task.deleteOne();
      throw error;
    }
    await recordTaskActivity({
      taskId: task._id,
      ownerId: task.owner,
      actorId: req.user._id,
      action: "task.created",
      summary: `Created task "${task.title}"`,
    });
    return res.status(201).json({ status: "success", data: { task, subtasksCreated: subtasks.length, checklistCreated: checklist.length } });
  } catch (error) {
    return aiError(res, error);
  }
}
