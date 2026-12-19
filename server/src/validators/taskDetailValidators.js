const taskStatuses = new Set(["todo", "in-progress", "done"]);

function isObjectBody(body) {
  return body !== null && typeof body === "object" && !Array.isArray(body);
}

function invalid(res, message) {
  return res.status(400).json({ status: "error", message });
}

function hasUnsupportedFields(body, allowed) {
  return Object.keys(body).some((key) => !allowed.has(key));
}

export function validateSubtaskCreate(req, res, next) {
  const body = req.body;
  const allowedFields = new Set(["title", "description", "status"]);
  if (!isObjectBody(body) || hasUnsupportedFields(body, allowedFields)) {
    return invalid(res, "Subtask fields are invalid");
  }

  if (
    typeof body.title !== "string" ||
    !body.title.trim() ||
    body.title.trim().length > 160 ||
    (body.description !== undefined && (typeof body.description !== "string" || body.description.length > 2000)) ||
    (body.status !== undefined && !taskStatuses.has(body.status))
  ) {
    return invalid(res, "Subtask fields are invalid");
  }

  req.validatedSubtask = {
    title: body.title.trim(),
    ...(body.description !== undefined && { description: body.description.trim() }),
    ...(body.status !== undefined && { status: body.status }),
  };
  return next();
}

export function validateSubtaskUpdate(req, res, next) {
  const body = req.body;
  const allowedFields = new Set(["title", "description", "status"]);
  if (!isObjectBody(body) || Object.keys(body).length === 0 || hasUnsupportedFields(body, allowedFields)) {
    return invalid(res, "Provide valid subtask fields");
  }

  const patch = {};
  if ("title" in body) {
    if (typeof body.title !== "string" || !body.title.trim() || body.title.trim().length > 160) {
      return invalid(res, "Subtask title is invalid");
    }
    patch.title = body.title.trim();
  }
  if ("description" in body) {
    if (typeof body.description !== "string" || body.description.length > 2000) {
      return invalid(res, "Subtask description is invalid");
    }
    patch.description = body.description.trim();
  }
  if ("status" in body) {
    if (!taskStatuses.has(body.status)) return invalid(res, "Subtask status is invalid");
    patch.status = body.status;
  }
  req.validatedSubtask = patch;
  return next();
}

export function validateChecklistCreate(req, res, next) {
  const body = req.body;
  if (
    !isObjectBody(body) ||
    hasUnsupportedFields(body, new Set(["title"])) ||
    typeof body.title !== "string" ||
    !body.title.trim() ||
    body.title.trim().length > 160
  ) {
    return invalid(res, "Checklist item title is invalid");
  }
  req.validatedChecklistItem = { title: body.title.trim() };
  return next();
}

export function validateChecklistUpdate(req, res, next) {
  const body = req.body;
  const allowedFields = new Set(["title", "completed"]);
  if (!isObjectBody(body) || Object.keys(body).length === 0 || hasUnsupportedFields(body, allowedFields)) {
    return invalid(res, "Provide valid checklist item fields");
  }

  const patch = {};
  if ("title" in body) {
    if (typeof body.title !== "string" || !body.title.trim() || body.title.trim().length > 160) {
      return invalid(res, "Checklist item title is invalid");
    }
    patch.title = body.title.trim();
  }
  if ("completed" in body) {
    if (typeof body.completed !== "boolean") return invalid(res, "Checklist completion value is invalid");
    patch.completed = body.completed;
  }
  req.validatedChecklistItem = patch;
  return next();
}

export function validateCommentCreate(req, res, next) {
  const body = req.body;
  if (
    !isObjectBody(body) ||
    hasUnsupportedFields(body, new Set(["body"])) ||
    typeof body.body !== "string" ||
    !body.body.trim() ||
    body.body.trim().length > 4000
  ) {
    return invalid(res, "Comment text is invalid");
  }
  req.validatedComment = { body: body.body.trim() };
  return next();
}

export function validateCommentUpdate(req, res, next) {
  return validateCommentCreate(req, res, () => {
    req.validatedComment = { body: req.validatedComment.body };
    return next();
  });
}
