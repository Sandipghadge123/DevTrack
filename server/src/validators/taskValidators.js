import mongoose from "mongoose";

const statuses = new Set(["todo", "in-progress", "done"]);
const priorities = new Set(["low", "medium", "high", "urgent"]);
const allowedFields = new Set([
  "title",
  "description",
  "status",
  "priority",
  "estimatedMinutes",
  "recurrence",
  "startDate",
  "dueDate",
  "dependencies",
  "projectId",
]);

function isObjectBody(body) {
  return body !== null && typeof body === "object" && !Array.isArray(body);
}

function parseDate(value) {
  if (value === null || value === "") return null;
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}(?:T.*)?$/.test(value)) {
    return undefined;
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value.slice(0, 10)) {
    return undefined;
  }
  return date;
}

function validDateRange(startDate, dueDate) {
  return !startDate || !dueDate || startDate <= dueDate;
}

function parseDependencies(value) {
  if (!Array.isArray(value) || value.some((id) => typeof id !== "string" || !mongoose.isObjectIdOrHexString(id))) {
    return undefined;
  }
  const uniqueIds = new Set(value.map((id) => id.toLowerCase()));
  return uniqueIds.size === value.length ? value : undefined;
}

export function parseRecurrence(value) {
  const frequencies = new Set(["daily", "weekly", "monthly"]);
  if (
    value === null ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    Object.keys(value).some((key) => !["enabled", "frequency"].includes(key)) ||
    typeof value.enabled !== "boolean" ||
    (value.frequency !== undefined && value.frequency !== null && !frequencies.has(value.frequency)) ||
    (value.enabled && !frequencies.has(value.frequency))
  ) {
    return undefined;
  }
  return {
    enabled: value.enabled,
    frequency: value.frequency ?? null,
  };
}

function invalid(res, message = "Task fields are invalid") {
  return res.status(400).json({ status: "error", message });
}

export function validateTaskCreate(req, res, next) {
  const body = req.body;
  if (!isObjectBody(body)) return invalid(res, "Request body must be a JSON object");
  if (Object.keys(body).some((key) => !allowedFields.has(key))) {
    return invalid(res, "Request contains unsupported fields");
  }

  const {
    title,
    description,
    status,
    priority,
    estimatedMinutes,
    recurrence,
    startDate,
    dueDate,
    dependencies,
    projectId,
  } = body;
  const parsedStartDate = startDate === undefined ? undefined : parseDate(startDate);
  const parsedDueDate = dueDate === undefined ? undefined : parseDate(dueDate);
  const parsedDependencies = dependencies === undefined ? undefined : parseDependencies(dependencies);
  const parsedRecurrence = recurrence === undefined ? undefined : parseRecurrence(recurrence);

  if (
    typeof title !== "string" ||
    !title.trim() ||
    title.trim().length > 160 ||
    (description !== undefined && (typeof description !== "string" || description.length > 5000)) ||
    (status !== undefined && !statuses.has(status)) ||
    (priority !== undefined && !priorities.has(priority)) ||
    (estimatedMinutes !== undefined &&
      estimatedMinutes !== null &&
      (!Number.isInteger(estimatedMinutes) || estimatedMinutes < 0 || estimatedMinutes > 100000)) ||
    (recurrence !== undefined && parsedRecurrence === undefined) ||
    (startDate !== undefined && parsedStartDate === undefined) ||
    (dueDate !== undefined && parsedDueDate === undefined) ||
    (dependencies !== undefined && parsedDependencies === undefined) ||
    !validDateRange(parsedStartDate, parsedDueDate) ||
    typeof projectId !== "string" ||
    !mongoose.isObjectIdOrHexString(projectId)
  ) {
    return invalid(res);
  }

  req.validatedTask = {
    title: title.trim(),
    ...(description !== undefined && { description: description.trim() }),
    ...(status !== undefined && { status }),
    ...(priority !== undefined && { priority }),
    ...(estimatedMinutes !== undefined && { estimatedMinutes }),
    ...(recurrence !== undefined && { recurrence: parsedRecurrence }),
    ...(startDate !== undefined && { startDate: parsedStartDate }),
    ...(dueDate !== undefined && { dueDate: parsedDueDate }),
    ...(dependencies !== undefined && { dependencies: parsedDependencies }),
    projectId,
  };
  return next();
}

export function validateTaskUpdate(req, res, next) {
  const body = req.body;
  if (!isObjectBody(body) || Object.keys(body).length === 0) {
    return invalid(res, "Provide at least one task field");
  }
  if (Object.keys(body).some((key) => !allowedFields.has(key))) {
    return invalid(res, "Request contains unsupported fields");
  }

  const patch = {};
  if ("title" in body) {
    if (typeof body.title !== "string" || !body.title.trim() || body.title.trim().length > 160) {
      return invalid(res, "Task title is invalid");
    }
    patch.title = body.title.trim();
  }
  if ("description" in body) {
    if (typeof body.description !== "string" || body.description.length > 5000) {
      return invalid(res, "Task description is invalid");
    }
    patch.description = body.description.trim();
  }
  if ("status" in body) {
    if (!statuses.has(body.status)) return invalid(res, "Task status is invalid");
    patch.status = body.status;
  }
  if ("priority" in body) {
    if (!priorities.has(body.priority)) return invalid(res, "Task priority is invalid");
    patch.priority = body.priority;
  }
  if ("estimatedMinutes" in body) {
    if (
      body.estimatedMinutes !== null &&
      (!Number.isInteger(body.estimatedMinutes) || body.estimatedMinutes < 0 || body.estimatedMinutes > 100000)
    ) {
      return invalid(res, "Task estimate must be a whole number between 0 and 100000 minutes");
    }
    patch.estimatedMinutes = body.estimatedMinutes;
  }
  if ("recurrence" in body) {
    const recurrence = parseRecurrence(body.recurrence);
    if (recurrence === undefined) return invalid(res, "Task recurrence settings are invalid");
    patch.recurrence = recurrence;
  }
  if ("dueDate" in body) {
    const date = parseDate(body.dueDate);
    if (date === undefined) return invalid(res, "Task due date is invalid");
    patch.dueDate = date;
  }
  if ("startDate" in body) {
    const date = parseDate(body.startDate);
    if (date === undefined) return invalid(res, "Task start date is invalid");
    patch.startDate = date;
  }
  if ("dependencies" in body) {
    const dependencies = parseDependencies(body.dependencies);
    if (dependencies === undefined) return invalid(res, "Task dependencies are invalid");
    patch.dependencies = dependencies;
  }
  if ("projectId" in body) {
    if (typeof body.projectId !== "string" || !mongoose.isObjectIdOrHexString(body.projectId)) {
      return invalid(res, "Task project ID is invalid");
    }
    patch.projectId = body.projectId;
  }

  req.validatedTask = patch;
  return next();
}
