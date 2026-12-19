import mongoose from "mongoose";
import Project from "../models/Project.js";
import Workspace from "../models/Workspace.js";
import WorkspaceMember from "../models/WorkspaceMember.js";
import Subtask from "../models/Subtask.js";
import Task from "../models/Task.js";
import TaskActivity from "../models/TaskActivity.js";
import TaskAttachment from "../models/TaskAttachment.js";
import TaskComment from "../models/TaskComment.js";
import TimeEntry from "../models/TimeEntry.js";
import { recordTaskActivity } from "../utils/taskActivity.js";
import { removeStoredAttachment } from "../utils/privateStorage.js";
import { nextRecurringDate } from "../utils/taskRecurrence.js";
import { actionAllowed, authorizeTask, getTaskAccess, getWorkspaceRole } from "../utils/taskAccess.js";

const priorityOrder = { low: 0, medium: 1, high: 2, urgent: 3 };

function invalidId(res) {
  return res.status(400).json({ status: "error", message: "Task ID is invalid" });
}

function parseDateFilter(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? null : date;
}

async function projectPermission(project, userId, action = "read") {
  if (!project) return false;
  if (!project.workspace) return String(project.owner) === String(userId);
  return actionAllowed(await getWorkspaceRole(project.workspace, userId), action);
}

async function findAccessibleProject(projectId, userId, action = "read") {
  if (!mongoose.isValidObjectId(projectId)) return null;
  const project = await Project.findById(projectId);
  return (await projectPermission(project, userId, action)) ? project : null;
}

async function accessibleProjectIds(userId) {
  const owned = await Workspace.find({ owner: userId }).select("_id");
  const memberships = await WorkspaceMember.find({
    user: userId, role: { $in: ["admin", "member", "viewer"] },
  }).select("workspace");
  const ids = [...owned.map((w) => w._id), ...memberships.map((m) => m.workspace)];
  const projects = await Project.find({
    $or: [{ owner: userId, workspace: null }, { workspace: { $in: ids } }],
  }).select("_id");
  return projects.map((project) => project._id);
}

async function findAccessibleTask(taskId, userId, action = "read") {
  const access = await getTaskAccess(taskId, userId, action);
  return access.status === "allowed" ? access.task : null;
}

async function validateDependencies(owner, projectId, dependencies, taskId) {
  const dependencyIds = dependencies.map(String);
  if (new Set(dependencyIds).size !== dependencyIds.length || (taskId && dependencyIds.includes(String(taskId)))) {
    return "A task cannot depend on itself or list a dependency more than once";
  }

  if (dependencyIds.length === 0) return null;

  const tasks = await Task.find({ project: projectId }).select("_id dependencies");
  const tasksById = new Map(tasks.map((task) => [String(task._id), task]));
  if (dependencyIds.some((id) => !tasksById.has(id))) {
    return "Dependencies must belong to this user's project";
  }

  if (!taskId) return null;

  for (const dependencyId of dependencyIds) {
    const pending = [dependencyId];
    const visited = new Set();
    while (pending.length) {
      const currentId = pending.pop();
      if (currentId === String(taskId)) return "Task dependencies cannot contain a cycle";
      if (visited.has(currentId)) continue;
      visited.add(currentId);
      const task = tasksById.get(currentId);
      if (task) pending.push(...task.dependencies.map(String));
    }
  }

  return null;
}

export async function listTasks(req, res) {
  const filter = { project: { $in: await accessibleProjectIds(req.user._id) } };
  const { from, to, status, priority, search } = req.query;
  const sortBy = req.query.sort ?? "createdAt";
  const sortOrder = req.query.order ?? "desc";

  if (!["createdAt", "priority", "dueDate"].includes(sortBy)) {
    return res.status(400).json({ status: "error", message: "Task sort field is invalid" });
  }
  if (!["asc", "desc"].includes(sortOrder)) {
    return res.status(400).json({ status: "error", message: "Task sort order is invalid" });
  }
  if (priority !== undefined && !["low", "medium", "high", "urgent"].includes(priority)) {
    return res.status(400).json({ status: "error", message: "Task priority filter is invalid" });
  }
  if (search !== undefined) {
    if (typeof search !== "string" || !search.trim() || search.trim().length > 100) {
      return res.status(400).json({ status: "error", message: "Task search text is invalid" });
    }
    const escapedSearch = search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    filter.$or = [
      { title: { $regex: escapedSearch, $options: "i" } },
      { description: { $regex: escapedSearch, $options: "i" } },
    ];
  }

  if (req.query.projectId !== undefined) {
    if (!mongoose.isObjectIdOrHexString(req.query.projectId)) {
      return res.status(400).json({ status: "error", message: "Project ID is invalid" });
    }

    const project = await findAccessibleProject(req.query.projectId, req.user._id, "read");
    if (!project) {
      return res.status(404).json({ status: "error", message: "Project not found" });
    }
    filter.project = project._id;
  }

  if (status !== undefined) {
    if (!["todo", "in-progress", "done"].includes(status)) {
      return res.status(400).json({ status: "error", message: "Task status filter is invalid" });
    }
    filter.status = status;
  }
  if (priority !== undefined) filter.priority = priority;

  if (from !== undefined || to !== undefined) {
    const start = from === undefined ? undefined : parseDateFilter(from);
    const end = to === undefined ? undefined : parseDateFilter(to);
    if ((from !== undefined && !start) || (to !== undefined && !end) || (start && end && start > end)) {
      return res.status(400).json({ status: "error", message: "Task date filter is invalid" });
    }
    filter.dueDate = {
      ...(start && { $gte: start }),
      ...(end && { $lt: new Date(end.getTime() + 24 * 60 * 60 * 1000) }),
    };
  }

  const tasks = await Task.find(filter).sort(
    sortBy === "createdAt"
      ? { createdAt: sortOrder === "asc" ? 1 : -1 }
      : { createdAt: -1 },
  );
  if (sortBy === "priority") {
    tasks.sort((left, right) => {
      const difference = priorityOrder[left.priority] - priorityOrder[right.priority];
      return (sortOrder === "asc" ? difference : -difference) ||
        right.createdAt.getTime() - left.createdAt.getTime();
    });
  } else if (sortBy === "dueDate") {
    tasks.sort((left, right) => {
      const leftDate = left.dueDate?.getTime() ?? null;
      const rightDate = right.dueDate?.getTime() ?? null;
      if (leftDate === null) return rightDate === null ? 0 : 1;
      if (rightDate === null) return -1;
      return (sortOrder === "asc" ? leftDate - rightDate : rightDate - leftDate) ||
        right.createdAt.getTime() - left.createdAt.getTime();
    });
  }
  return res.status(200).json({ status: "success", data: { tasks } });
}

async function ensureNextRecurringTask(task) {
  if (!task.recurrence?.enabled) return null;

  const recurrenceSeries = task.recurrenceSeries || task._id;
  const recurrenceNumber = task.recurrenceSeries ? task.recurrenceNumber + 1 : 1;
  const existing = await Task.findOne({
    owner: task.owner,
    recurrenceSeries,
    recurrenceNumber,
  });
  if (existing) return existing;

  const anchor = task.dueDate || task.startDate;
  let startDate = task.startDate;
  let dueDate = task.dueDate;
  if (anchor) {
    const nextAnchor = nextRecurringDate(anchor, task.recurrence.frequency);
    const offset = nextAnchor.getTime() - anchor.getTime();
    startDate = task.startDate ? new Date(task.startDate.getTime() + offset) : null;
    dueDate = task.dueDate ? nextAnchor : null;
  }

  let nextTask;
  let created = false;
  try {
    nextTask = await Task.create({
      title: task.title,
      description: task.description,
      status: "todo",
      priority: task.priority,
      estimatedMinutes: task.estimatedMinutes,
      recurrence: task.recurrence,
      recurrenceSeries,
      recurrenceNumber,
      startDate,
      dueDate,
      dependencies: [],
      checklist: task.checklist.map((item) => ({ title: item.title, completed: false })),
      project: task.project,
      owner: task.owner,
    });
    created = true;
  } catch (error) {
    if (error.code !== 11000) throw error;
    nextTask = await Task.findOne({ owner: task.owner, recurrenceSeries, recurrenceNumber });
    if (!nextTask) throw error;
  }

  if (created) {
    await recordTaskActivity({
      taskId: nextTask._id,
      ownerId: task.owner,
      actorId: task.owner,
      action: "task.recurrence_created",
      summary: `Created recurring task "${nextTask.title}"`,
    });
  }
  return nextTask;
}

export async function createTask(req, res) {
  const project = await findAccessibleProject(req.validatedTask.projectId, req.user._id, "create");
  if (!project) {
    const requestedProject = await Project.findById(req.validatedTask.projectId);
    if (requestedProject?.workspace) {
      const role = await getWorkspaceRole(requestedProject.workspace, req.user._id);
      if (role && !actionAllowed(role, "create")) {
        return res.status(403).json({ status: "error", message: "You do not have permission to perform this action" });
      }
    }
    return res.status(404).json({ status: "error", message: "Project not found" });
  }

  const { projectId, ...fields } = req.validatedTask;
  const dependencyError = await validateDependencies(
    req.user._id,
    project._id,
    fields.dependencies || [],
  );
  if (dependencyError) {
    return res.status(400).json({ status: "error", message: dependencyError });
  }

  const task = await Task.create({
    ...fields,
    completedAt: fields.status === "done" ? new Date() : null,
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
    ownerId: task.owner,
    actorId: req.user._id,
    action: "task.created",
    summary: `Created task "${task.title}"`,
  });
  return res.status(201).json({ status: "success", data: { task } });
}

export async function getTask(req, res) {
  if (!mongoose.isObjectIdOrHexString(req.params.id)) return invalidId(res);
  const task = await authorizeTask(req, res, "read");
  if (!task) return;
  return res.status(200).json({ status: "success", data: { task } });
}

export async function updateTask(req, res) {
  if (!mongoose.isObjectIdOrHexString(req.params.id)) return invalidId(res);

  const patch = { ...req.validatedTask };
  const activityEvents = [];
  const currentTask = await authorizeTask(req, res, "update");
  if (!currentTask) return;

  const effectiveStartDate = patch.startDate === undefined ? currentTask.startDate : patch.startDate;
  const effectiveDueDate = patch.dueDate === undefined ? currentTask.dueDate : patch.dueDate;
  if (effectiveStartDate && effectiveDueDate && effectiveStartDate > effectiveDueDate) {
    return res.status(400).json({ status: "error", message: "Task start date must be on or before its due date" });
  }

  let projectId = currentTask.project;
  if (patch.projectId !== undefined) {
    const project = await findAccessibleProject(patch.projectId, req.user._id, "update");
    if (!project) {
      return res.status(404).json({ status: "error", message: "Project not found" });
    }
    const oldProject = await Project.findById(currentTask.project);
    if (String(oldProject?.workspace || "") !== String(project.workspace || "")) {
      return res.status(400).json({ status: "error", message: "Moving tasks between workspaces is not supported" });
    }
    projectId = project._id;
    patch.project = project._id;
    delete patch.projectId;
  }

  if (patch.dependencies !== undefined || String(projectId) !== String(currentTask.project)) {
    const dependencies = patch.dependencies || currentTask.dependencies;
    const dependencyError = await validateDependencies(
      req.user._id,
      projectId,
      dependencies,
      currentTask._id,
    );
    if (dependencyError) {
      return res.status(400).json({ status: "error", message: dependencyError });
    }
  }

  if (patch.status !== undefined) {
    if (patch.status !== currentTask.status) {
      activityEvents.push({
        action: "task.status_changed",
        summary: `Changed task status to ${patch.status}`,
        details: { from: currentTask.status, to: patch.status },
      });
    }
    if (patch.status === "done" && currentTask.status !== "done") {
      patch.completedAt = new Date();
    } else if (patch.status !== "done") {
      patch.completedAt = null;
    }
  }
  if (patch.priority !== undefined && patch.priority !== currentTask.priority) {
    activityEvents.push({
      action: "task.priority_changed",
      summary: `Changed task priority to ${patch.priority}`,
      details: { from: currentTask.priority, to: patch.priority },
    });
  }
  if (
    patch.dueDate !== undefined &&
    (patch.dueDate?.getTime() ?? null) !== (currentTask.dueDate?.getTime() ?? null)
  ) {
    activityEvents.push({
      action: "task.deadline_changed",
      summary: patch.dueDate ? "Changed task deadline" : "Removed task deadline",
      details: {
        from: currentTask.dueDate,
        to: patch.dueDate,
      },
    });
  }

  const task = await Task.findOneAndUpdate(
    { _id: req.params.id },
    { $set: patch },
    { new: true, runValidators: true },
  );
  if (!task) {
    return res.status(404).json({ status: "error", message: "Task not found" });
  }

  if (task.recurrence.enabled && !task.recurrenceSeries) {
    task.recurrenceSeries = task._id;
    task.recurrenceNumber = 0;
    await task.save();
  }
  if (patch.status === "done") {
    await ensureNextRecurringTask(task);
  }

  await Promise.all(activityEvents.map((event) => recordTaskActivity({
    taskId: task._id,
    ownerId: task.owner,
    actorId: req.user._id,
    ...event,
  })));
  return res.status(200).json({ status: "success", data: { task } });
}

export async function deleteTask(req, res) {
  if (!mongoose.isObjectIdOrHexString(req.params.id)) return invalidId(res);

  const task = await authorizeTask(req, res, "delete");
  if (!task) return;

  const attachments = await TaskAttachment.find({
    task: task._id,
    owner: task.owner,
  }).select("+storageKey");
  for (const attachment of attachments) {
    await removeStoredAttachment(attachment.storageProvider || "local", attachment.storageKey);
  }

  await task.deleteOne();
  await Promise.all([
    Subtask.deleteMany({ parentTask: task._id }),
    TaskComment.deleteMany({ task: task._id }),
    TaskActivity.deleteMany({ task: task._id }),
    TaskAttachment.deleteMany({ task: task._id }),
    TimeEntry.deleteMany({ task: task._id }),
  ]);
  await Task.updateMany(
    { project: task.project, dependencies: task._id },
    { $pull: { dependencies: task._id } },
  );

  return res.status(200).json({ status: "success", message: "Task deleted" });
}
