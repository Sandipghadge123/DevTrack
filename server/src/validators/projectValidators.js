
import mongoose from "mongoose";

const statuses = new Set([
  "planning",
  "active",
  "completed",
  "on-hold",
]);

const allowedCreateFields = new Set([
  "name",
  "description",
  "status",
  "startDate",
  "dueDate",
  "milestones",
  "workspaceId",
]);

const allowedUpdateFields = new Set([
  "name",
  "description",
  "status",
  "startDate",
  "dueDate",
  "milestones",
]);

function isObjectBody(body) {
  return (
    body !== null &&
    typeof body === "object" &&
    !Array.isArray(body)
  );
}

function sendError(res, message) {
  return res.status(400).json({
    status: "error",
    message,
  });
}

function parseDate(value) {
  if (value === null || value === "") {
    return null;
  }

  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}(?:T.*)?$/.test(value)
  ) {
    return undefined;
  }

  const date = new Date(value);

  if (
    Number.isNaN(date.getTime()) ||
    date.toISOString().slice(0, 10) !== value.slice(0, 10)
  ) {
    return undefined;
  }

  return date;
}

function validDateRange(startDate, dueDate) {
  return (
    !startDate ||
    !dueDate ||
    startDate <= dueDate
  );
}

function parseMilestones(value) {
  if (!Array.isArray(value)) {
    return undefined;
  }

  const milestones = [];

  for (const milestone of value) {
    if (
      milestone === null ||
      typeof milestone !== "object" ||
      Array.isArray(milestone) ||
      Object.keys(milestone).some(
        (key) =>
          !["name", "date", "completed"].includes(key)
      )
    ) {
      return undefined;
    }

    const date = parseDate(milestone.date);

    if (
      typeof milestone.name !== "string" ||
      !milestone.name.trim() ||
      milestone.name.trim().length > 120 ||
      date === undefined ||
      date === null ||
      (milestone.completed !== undefined &&
        typeof milestone.completed !== "boolean")
    ) {
      return undefined;
    }

    milestones.push({
      name: milestone.name.trim(),
      date,
      ...(milestone.completed !== undefined && {
        completed: milestone.completed,
      }),
    });
  }

  return milestones;
}

function validateWorkspaceId(value) {
  if (value === undefined || value === null) {
    return true;
  }

  return (
    typeof value === "string" &&
    mongoose.isValidObjectId(value)
  );
}

export function validateProjectCreate(req, res, next) {
  const body = req.body;

  if (!isObjectBody(body)) {
    return sendError(
      res,
      "Request body must be a JSON object"
    );
  }

  if (
    Object.keys(body).some(
      (key) => !allowedCreateFields.has(key)
    )
  ) {
    return sendError(
      res,
      "Request contains unsupported fields"
    );
  }

  const {
    name,
    description,
    status,
    startDate,
    dueDate,
    milestones,
    workspaceId,
  } = body;

  const parsedStartDate =
    startDate === undefined
      ? undefined
      : parseDate(startDate);

  const parsedDueDate =
    dueDate === undefined
      ? undefined
      : parseDate(dueDate);

  const parsedMilestones =
    milestones === undefined
      ? undefined
      : parseMilestones(milestones);

  if (
    typeof name !== "string" ||
    !name.trim() ||
    name.trim().length > 120 ||
    (description !== undefined &&
      (typeof description !== "string" ||
        description.length > 5000)) ||
    (status !== undefined && !statuses.has(status)) ||
    (startDate !== undefined &&
      parsedStartDate === undefined) ||
    (dueDate !== undefined &&
      parsedDueDate === undefined) ||
    (milestones !== undefined &&
      parsedMilestones === undefined) ||
    !validateWorkspaceId(workspaceId) ||
    !validDateRange(parsedStartDate, parsedDueDate)
  ) {
    return sendError(
      res,
      "Project fields are invalid"
    );
  }

  req.validatedProject = {
    name: name.trim(),

    ...(description !== undefined && {
      description: description.trim(),
    }),

    ...(status !== undefined && {
      status,
    }),

    ...(startDate !== undefined && {
      startDate: parsedStartDate,
    }),

    ...(dueDate !== undefined && {
      dueDate: parsedDueDate,
    }),

    ...(milestones !== undefined && {
      milestones: parsedMilestones,
    }),

    ...(workspaceId !== undefined && {
      workspaceId,
    }),
  };

  return next();
}

export function validateProjectUpdate(req, res, next) {
  const body = req.body;

  if (
    !isObjectBody(body) ||
    Object.keys(body).length === 0
  ) {
    return sendError(
      res,
      "Provide at least one project field"
    );
  }

  if (
    Object.keys(body).some(
      (key) => !allowedUpdateFields.has(key)
    )
  ) {
    return sendError(
      res,
      "Request contains unsupported fields"
    );
  }

  const patch = {};

  if ("name" in body) {
    if (
      typeof body.name !== "string" ||
      !body.name.trim() ||
      body.name.trim().length > 120
    ) {
      return sendError(
        res,
        "Project name is invalid"
      );
    }

    patch.name = body.name.trim();
  }

  if ("description" in body) {
    if (
      typeof body.description !== "string" ||
      body.description.length > 5000
    ) {
      return sendError(
        res,
        "Project description is invalid"
      );
    }

    patch.description = body.description.trim();
  }

  if ("status" in body) {
    if (!statuses.has(body.status)) {
      return sendError(
        res,
        "Project status is invalid"
      );
    }

    patch.status = body.status;
  }

  if ("dueDate" in body) {
    const date = parseDate(body.dueDate);

    if (date === undefined) {
      return sendError(
        res,
        "Project due date is invalid"
      );
    }

    patch.dueDate = date;
  }

  if ("startDate" in body) {
    const date = parseDate(body.startDate);

    if (date === undefined) {
      return sendError(
        res,
        "Project start date is invalid"
      );
    }

    patch.startDate = date;
  }

  if ("milestones" in body) {
    const milestones = parseMilestones(
      body.milestones
    );

    if (milestones === undefined) {
      return sendError(
        res,
        "Project milestones are invalid"
      );
    }

    patch.milestones = milestones;
  }

  if (
    !validDateRange(
      patch.startDate,
      patch.dueDate
    )
  ) {
    return sendError(
      res,
      "Project start date must be on or before its due date"
    );
  }

  req.validatedProject = patch;

  return next();
}
