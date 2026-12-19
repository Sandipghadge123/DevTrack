import mongoose from "mongoose";
import { parseRecurrence } from "./taskValidators.js";

const priorities = new Set(["low", "medium", "high", "urgent"]);
const templateFields = new Set([
  "name",
  "title",
  "description",
  "priority",
  "estimatedMinutes",
  "recurrence",
]);

function invalid(res, message = "Task template fields are invalid") {
  return res.status(400).json({ status: "error", message });
}

function isObjectBody(body) {
  return body !== null && typeof body === "object" && !Array.isArray(body);
}

function validateTemplateFields(body, partial) {
  if (
    !isObjectBody(body) ||
    (partial && Object.keys(body).length === 0) ||
    Object.keys(body).some((key) => !templateFields.has(key))
  ) {
    return null;
  }

  const fields = {};
  for (const key of ["name", "title"]) {
    if (key in body) {
      const maxLength = key === "name" ? 100 : 160;
      if (typeof body[key] !== "string" || !body[key].trim() || body[key].trim().length > maxLength) {
        return null;
      }
      fields[key] = body[key].trim();
    } else if (!partial) {
      return null;
    }
  }
  if ("description" in body) {
    if (typeof body.description !== "string" || body.description.length > 5000) return null;
    fields.description = body.description.trim();
  }
  if ("priority" in body) {
    if (!priorities.has(body.priority)) return null;
    fields.priority = body.priority;
  }
  if ("estimatedMinutes" in body) {
    if (
      body.estimatedMinutes !== null &&
      (!Number.isInteger(body.estimatedMinutes) || body.estimatedMinutes < 0 || body.estimatedMinutes > 100000)
    ) {
      return null;
    }
    fields.estimatedMinutes = body.estimatedMinutes;
  }
  if ("recurrence" in body) {
    const recurrence = parseRecurrence(body.recurrence);
    if (recurrence === undefined) return null;
    fields.recurrence = recurrence;
  }
  return fields;
}

export function validateTemplateCreate(req, res, next) {
  const fields = validateTemplateFields(req.body, false);
  if (!fields) return invalid(res);
  req.validatedTemplate = fields;
  return next();
}

export function validateTemplateUpdate(req, res, next) {
  const fields = validateTemplateFields(req.body, true);
  if (!fields) return invalid(res);
  req.validatedTemplate = fields;
  return next();
}

function parseDate(value) {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}(?:T.*)?$/.test(value)) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value.slice(0, 10)) return null;
  return date;
}

export function validateTemplateTaskCreate(req, res, next) {
  const body = req.body;
  const allowedFields = new Set(["projectId", "startDate", "dueDate"]);
  if (
    !isObjectBody(body) ||
    Object.keys(body).some((key) => !allowedFields.has(key)) ||
    typeof body.projectId !== "string" ||
    !mongoose.isObjectIdOrHexString(body.projectId)
  ) {
    return invalid(res, "Task from template fields are invalid");
  }

  const startDate = parseDate(body.startDate);
  const dueDate = parseDate(body.dueDate);
  if (
    (body.startDate !== undefined && startDate === null) ||
    (body.dueDate !== undefined && dueDate === null) ||
    (startDate && dueDate && startDate > dueDate)
  ) {
    return invalid(res, "Task schedule dates are invalid");
  }
  req.validatedTemplateTask = {
    projectId: body.projectId,
    ...(body.startDate !== undefined && { startDate }),
    ...(body.dueDate !== undefined && { dueDate }),
  };
  return next();
}
