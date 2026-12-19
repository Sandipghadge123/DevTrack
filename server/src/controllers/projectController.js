
import mongoose from "mongoose";
import Project from "../models/Project.js";
import Workspace from "../models/Workspace.js";
import WorkspaceMember from "../models/WorkspaceMember.js";

const STATUSES = [
  "planning",
  "active",
  "completed",
  "on-hold",
];

const WORKSPACE_ROLES = [
  "owner",
  "admin",
  "member",
  "viewer",
];

function validId(id) {
  return mongoose.isValidObjectId(id);
}

function error(res, code, message) {
  return res.status(code).json({
    status: "error",
    message,
  });
}

async function getWorkspaceRole(workspaceId, userId) {
  if (!validId(workspaceId) || !validId(userId)) {
    return null;
  }

  const workspace = await Workspace.findById(workspaceId);

  if (!workspace) {
    return null;
  }

  if (String(workspace.owner) === String(userId)) {
    return "owner";
  }

  const membership = await WorkspaceMember.findOne({
    workspace: workspaceId,
    user: userId,
  });

  if (
    !membership ||
    !WORKSPACE_ROLES.includes(membership.role)
  ) {
    return null;
  }

  // Owner authority comes from Workspace.owner.
  // A membership record cannot independently grant it.
  if (membership.role === "owner") {
    return null;
  }

  return membership.role;
}

async function projectAccess(project, userId, action) {
  if (!project.workspace) {
    return String(project.owner) === String(userId);
  }

  const role = await getWorkspaceRole(
    project.workspace,
    userId,
  );

  if (!role) {
    return false;
  }

  switch (action) {
    case "read":
      return true;

    case "create":
    case "update":
      return ["owner", "admin", "member"].includes(role);

    case "delete":
      return ["owner", "admin"].includes(role);

    default:
      return false;
  }
}

export async function listProjects(req, res) {
  const userId = req.user._id;
  const { status, search, workspaceId } = req.query;

  if (
    status !== undefined &&
    (typeof status !== "string" ||
      !STATUSES.includes(status))
  ) {
    return error(
      res,
      400,
      "Project status filter is invalid",
    );
  }

  if (
    search !== undefined &&
    (typeof search !== "string" || search.length > 100)
  ) {
    return error(
      res,
      400,
      "Project search is invalid",
    );
  }

  const filter = {};

  if (workspaceId !== undefined) {
    if (
      typeof workspaceId !== "string" ||
      !validId(workspaceId)
    ) {
      return error(res, 400, "Workspace ID is invalid");
    }

    const role = await getWorkspaceRole(
      workspaceId,
      userId,
    );

    if (!role) {
      return error(res, 403, "Workspace access denied");
    }

    filter.workspace = workspaceId;
  } else {
    const ownedWorkspaces = await Workspace.find({
      owner: userId,
    }).select("_id");

    const memberships = await WorkspaceMember.find({
      user: userId,
      role: {
        $in: ["admin", "member", "viewer"],
      },
    }).select("workspace");

    const workspaceIds = [
      ...ownedWorkspaces.map((item) => item._id),
      ...memberships.map((item) => item.workspace),
    ];

    filter.$or = [
      {
        owner: userId,
        workspace: null,
      },
      {
        workspace: { $in: workspaceIds },
      },
    ];
  }

  if (status !== undefined) {
    filter.status = status;
  }

  if (search !== undefined) {
    const escaped = search.replace(
      /[.*+?^${}()|[\]\\]/g,
      "\\$&",
    );

    filter.name = {
      $regex: escaped,
      $options: "i",
    };
  }

  const projects = await Project.find(filter).sort({
    createdAt: -1,
  });

  return res.status(200).json({
    status: "success",
    data: { projects },
  });
}

export async function createProject(req, res) {
  const userId = req.user._id;

  // Separate workspace selection from actual project fields.
  // workspaceId is an API input, not a Project schema field.
  const {
    workspaceId,
    ...projectData
  } = req.validatedProject;

  let workspace = null;

  if (workspaceId !== undefined && workspaceId !== null) {
    if (
      typeof workspaceId !== "string" ||
      !validId(workspaceId)
    ) {
      return error(res, 400, "Workspace ID is invalid");
    }

    const role = await getWorkspaceRole(
      workspaceId,
      userId,
    );

    if (!role) {
      return error(res, 403, "Workspace access denied");
    }

    if (
      !["owner", "admin", "member"].includes(role)
    ) {
      return error(
        res,
        403,
        "You do not have permission to create workspace projects",
      );
    }

    workspace = workspaceId;
  }

  const project = await Project.create({
    ...projectData,
    owner: userId,
    workspace,
  });

  return res.status(201).json({
    status: "success",
    data: { project },
  });
}

export async function getProject(req, res) {
  if (!validId(req.params.id)) {
    return error(res, 400, "Project ID is invalid");
  }

  const project = await Project.findById(
    req.params.id,
  );

  if (!project) {
    return error(res, 404, "Project not found");
  }

  const allowed = await projectAccess(
    project,
    req.user._id,
    "read",
  );

  if (!allowed) {
    return error(res, 404, "Project not found");
  }

  return res.status(200).json({
    status: "success",
    data: { project },
  });
}

export async function updateProject(req, res) {
  if (!validId(req.params.id)) {
    return error(res, 400, "Project ID is invalid");
  }

  const existingProject = await Project.findById(
    req.params.id,
  );

  if (!existingProject) {
    return error(res, 404, "Project not found");
  }

  const allowed = await projectAccess(
    existingProject,
    req.user._id,
    "update",
  );

  if (!allowed) {
    return error(
      res,
      403,
      "Project update permission denied",
    );
  }

  const updates = {
    ...req.validatedProject,
  };

  // Prevent ownership or workspace reassignment.
  delete updates.owner;
  delete updates.workspace;
  delete updates.workspaceId;

  const startDate =
    updates.startDate === undefined
      ? existingProject.startDate
      : updates.startDate;

  const dueDate =
    updates.dueDate === undefined
      ? existingProject.dueDate
      : updates.dueDate;

  if (
    startDate &&
    dueDate &&
    new Date(startDate) > new Date(dueDate)
  ) {
    return error(
      res,
      400,
      "Project start date must be on or before its due date",
    );
  }

  const project = await Project.findByIdAndUpdate(
    req.params.id,
    {
      $set: updates,
    },
    {
      new: true,
      runValidators: true,
    },
  );

  if (!project) {
    return error(res, 404, "Project not found");
  }

  return res.status(200).json({
    status: "success",
    data: { project },
  });
}

export async function deleteProject(req, res) {
  if (!validId(req.params.id)) {
    return error(res, 400, "Project ID is invalid");
  }

  const project = await Project.findById(
    req.params.id,
  );

  if (!project) {
    return error(res, 404, "Project not found");
  }

  const allowed = await projectAccess(
    project,
    req.user._id,
    "delete",
  );

  if (!allowed) {
    return error(
      res,
      403,
      "Project delete permission denied",
    );
  }

  await Project.deleteOne({
    _id: project._id,
  });

  return res.status(200).json({
    status: "success",
    message: "Project deleted",
  });
}
