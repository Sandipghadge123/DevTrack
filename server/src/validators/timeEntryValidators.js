function invalid(res, message) {
  return res.status(400).json({ status: "error", message });
}

function isObjectBody(body) {
  return body !== null && typeof body === "object" && !Array.isArray(body);
}

function validDescription(value) {
  return value === undefined || (typeof value === "string" && value.trim().length <= 500);
}

function parseTimestamp(value) {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}T.+(?:Z|[+-]\d{2}:\d{2})$/.test(value)
  ) {
    return null;
  }
  const date = new Date(value);
  const calendarDate = new Date(`${value.slice(0, 10)}T00:00:00.000Z`);
  if (
    Number.isNaN(date.getTime()) ||
    Number.isNaN(calendarDate.getTime()) ||
    calendarDate.toISOString().slice(0, 10) !== value.slice(0, 10)
  ) {
    return null;
  }
  return date;
}

export function validateTimerStart(req, res, next) {
  const body = req.body;
  if (
    !isObjectBody(body) ||
    Object.keys(body).some((key) => key !== "description") ||
    !validDescription(body.description)
  ) {
    return invalid(res, "Timer start fields are invalid");
  }
  req.validatedTimeEntry = {
    description: body.description?.trim() || "",
  };
  return next();
}

export function validateManualTimeEntry(req, res, next) {
  const body = req.body;
  if (
    !isObjectBody(body) ||
    Object.keys(body).some((key) => !["startedAt", "endedAt", "description"].includes(key)) ||
    !("startedAt" in body) ||
    !("endedAt" in body) ||
    !validDescription(body.description)
  ) {
    return invalid(res, "Manual time entry fields are invalid");
  }

  const startedAt = parseTimestamp(body.startedAt);
  const endedAt = parseTimestamp(body.endedAt);
  if (!startedAt || !endedAt || endedAt <= startedAt || endedAt > new Date()) {
    return invalid(res, "Time entry dates must be valid, ordered, and not in the future");
  }

  req.validatedTimeEntry = {
    startedAt,
    endedAt,
    durationSeconds: Math.floor((endedAt.getTime() - startedAt.getTime()) / 1000),
    description: body.description?.trim() || "",
  };
  if (!req.validatedTimeEntry.durationSeconds) {
    return invalid(res, "Manual time entries must last at least one second");
  }
  return next();
}
