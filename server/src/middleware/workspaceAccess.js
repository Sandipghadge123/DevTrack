import mongoose from "mongoose";
import Workspace from "../models/Workspace.js";
import WorkspaceMember from "../models/WorkspaceMember.js";

const permissionRoles = Object.freeze({
  readWorkspace: ["owner", "admin", "member", "viewer"],
  updateWorkspace: ["owner", "admin"],
  deleteWorkspace: ["owner"],
  readMembers: ["owner", "admin", "member", "viewer"],
  manageMembers: ["owner", "admin"],
  readInvitations: ["owner", "admin"],
  manageInvitations: ["owner", "admin"],
  readTasks: ["owner", "admin", "member", "viewer"],
  writeTasks: ["owner", "admin", "member"],
});

export function canWorkspaceRolePerform(permission, role) {
  return permissionRoles[permission]?.includes(role) ?? false;
}

export function requireWorkspacePermission(permission) {
  if (!permissionRoles[permission]) {
    throw new TypeError(`Unknown workspace permission: ${permission}`);
  }

  return async function authorizeWorkspaceAccess(req, res, next) {
    const { workspaceId } = req.params;
    if (!mongoose.isObjectIdOrHexString(workspaceId)) {
      return res.status(400).json({ status: "error", message: "Workspace ID is invalid" });
    }

    const workspace = await Workspace.findById(workspaceId);
    if (!workspace) {
      return res.status(404).json({ status: "error", message: "Workspace not found" });
    }

    const isOwner = String(workspace.owner) === String(req.user._id);
    const member = isOwner
      ? await WorkspaceMember.findOne({ workspace: workspace._id, user: req.user._id })
      : await WorkspaceMember.findOne({ workspace: workspace._id, user: req.user._id });

    if (!isOwner && !member) {
      return res.status(404).json({ status: "error", message: "Workspace not found" });
    }

    if (!isOwner && member.role === "owner") {
      return res.status(403).json({ status: "error", message: "Workspace owner membership is invalid" });
    }

    const role = isOwner ? "owner" : member.role;
    if (!canWorkspaceRolePerform(permission, role)) {
      return res.status(403).json({ status: "error", message: "You do not have permission to perform this action" });
    }

    req.workspace = workspace;
    req.workspaceMember = member;
    req.workspaceRole = role;
    return next();
  };
}
