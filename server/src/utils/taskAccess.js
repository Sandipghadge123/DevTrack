import mongoose from "mongoose";
import Project from "../models/Project.js";
import Task from "../models/Task.js";
import Workspace from "../models/Workspace.js";
import WorkspaceMember from "../models/WorkspaceMember.js";

export async function getWorkspaceRole(workspaceId, userId) {
  if (!mongoose.isValidObjectId(workspaceId)) return null;
  const workspace = await Workspace.findById(workspaceId).select("owner");
  if (!workspace) return null;
  if (String(workspace.owner) === String(userId)) return "owner";
  const membership = await WorkspaceMember.findOne({ workspace: workspaceId, user: userId });
  return ["admin", "member", "viewer"].includes(membership?.role) ? membership.role : null;
}

export function actionAllowed(role, action) {
  if (action === "read") return ["owner", "admin", "member", "viewer"].includes(role);
  if (action === "delete") return ["owner", "admin"].includes(role);
  if (["create", "update"].includes(action)) return ["owner", "admin", "member"].includes(role);
  return false;
}

export async function getTaskAccess(taskId, userId, action = "read") {
  if (!mongoose.isObjectIdOrHexString(taskId)) return { status: "invalid" };
  const task = await Task.findById(taskId);
  if (!task) return { status: "not_found" };
  const project = await Project.findById(task.project);
  if (!project) return { status: "not_found" };

  if (!project.workspace) {
    if (String(project.owner) !== String(userId)) return { status: "not_found" };
    return { status: "allowed", task, project, role: "owner" };
  }

  const role = await getWorkspaceRole(project.workspace, userId);
  if (!role) return { status: "not_found" };
  if (!actionAllowed(role, action)) return { status: "forbidden" };
  return { status: "allowed", task, project, role };
}

export async function authorizeTask(req, res, action = "read") {
  const taskId = req.params.id || req.params.taskId;
  if (!mongoose.isObjectIdOrHexString(taskId)) {
    res.status(400).json({ status: "error", message: "Task ID is invalid" });
    return null;
  }
  const access = await getTaskAccess(taskId, req.user._id, action);
  if (access.status === "invalid" || access.status === "not_found") {
    res.status(404).json({ status: "error", message: "Task not found" });
    return null;
  }
  if (access.status === "forbidden") {
    res.status(403).json({ status: "error", message: "You do not have permission to perform this action" });
    return null;
  }
  return access.task;
}

export async function findOwnedTask(taskId, owner) {
  if (!mongoose.isObjectIdOrHexString(taskId)) return null;
  return Task.findOne({ _id: taskId, owner });
}
