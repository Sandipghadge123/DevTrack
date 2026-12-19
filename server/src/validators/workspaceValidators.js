import mongoose from "mongoose";

const workspaceFields = new Set(["name", "description"]);
const memberRoles = new Set(["admin", "member", "viewer"]);
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isObjectBody(body) {
  return body !== null && typeof body === "object" && !Array.isArray(body);
}

function invalid(res, message) {
  return res.status(400).json({ status: "error", message });
}

function hasUnsupportedFields(body, allowedFields) {
  return Object.keys(body).some((key) => !allowedFields.has(key));
}

export function validateObjectIdParam(paramName) {
  return function validateId(req, res, next) {
    if (!mongoose.isObjectIdOrHexString(req.params[paramName])) {
      return invalid(res, `${paramName} is invalid`);
    }
    return next();
  };
}

export function validateWorkspaceCreate(req, res, next) {
  const { body } = req;
  if (!isObjectBody(body)) return invalid(res, "Request body must be a JSON object");
  if (hasUnsupportedFields(body, workspaceFields)) {
    return invalid(res, "Request contains unsupported fields");
  }

  const { name, description } = body;
  if (
    typeof name !== "string" ||
    !name.trim() ||
    name.trim().length > 120 ||
    (description !== undefined && (typeof description !== "string" || description.length > 1000))
  ) {
    return invalid(res, "Workspace fields are invalid");
  }

  req.validatedWorkspace = {
    name: name.trim(),
    ...(description !== undefined && { description: description.trim() }),
  };
  return next();
}

export function validateWorkspaceUpdate(req, res, next) {
  const { body } = req;
  if (!isObjectBody(body) || Object.keys(body).length === 0) {
    return invalid(res, "Provide at least one workspace field");
  }
  if (hasUnsupportedFields(body, workspaceFields)) {
    return invalid(res, "Request contains unsupported fields");
  }

  const patch = {};
  if ("name" in body) {
    if (typeof body.name !== "string" || !body.name.trim() || body.name.trim().length > 120) {
      return invalid(res, "Workspace name is invalid");
    }
    patch.name = body.name.trim();
  }
  if ("description" in body) {
    if (typeof body.description !== "string" || body.description.length > 1000) {
      return invalid(res, "Workspace description is invalid");
    }
    patch.description = body.description.trim();
  }

  req.validatedWorkspace = patch;
  return next();
}

export function validateMemberRoleUpdate(req, res, next) {
  const { body } = req;
  if (!isObjectBody(body) || Object.keys(body).length !== 1 || !("role" in body)) {
    return invalid(res, "Provide a valid member role");
  }
  if (!memberRoles.has(body.role)) {
    return invalid(res, "Member role is invalid");
  }

  req.validatedMemberRole = body.role;
  return next();
}

export function validateInvitationCreate(req, res, next) {
  const { body } = req;
  const allowedFields = new Set(["email", "role"]);
  if (!isObjectBody(body)) return invalid(res, "Request body must be a JSON object");
  if (hasUnsupportedFields(body, allowedFields)) {
    return invalid(res, "Request contains unsupported fields");
  }

  if (
    typeof body.email !== "string" ||
    body.email.length > 254 ||
    !emailPattern.test(body.email.trim()) ||
    !memberRoles.has(body.role)
  ) {
    return invalid(res, "Invitation email or role is invalid");
  }

  req.validatedInvitation = {
    email: body.email.trim().toLowerCase(),
    role: body.role,
  };
  return next();
}

export function validateInvitationToken(req, res, next) {
  const { body } = req;
  if (
    !isObjectBody(body) ||
    Object.keys(body).length !== 1 ||
    typeof body.token !== "string" ||
    !/^[a-f\d]{64}$/i.test(body.token)
  ) {
    return invalid(res, "Invitation token is invalid");
  }

  req.validatedInvitationToken = body.token;
  return next();
}
