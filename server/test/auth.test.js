import assert from "node:assert/strict";
import http from "node:http";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import mongoose from "mongoose";
import app from "../src/app.js";
import { connectDatabase } from "../src/config/database.js";
import Task from "../src/models/Task.js";
import TaskComment from "../src/models/TaskComment.js";
import TaskTemplate from "../src/models/TaskTemplate.js";
import TimeEntry from "../src/models/TimeEntry.js";
import {
  sanitizeAttachmentName,
  validateAttachmentContent,
  validateAttachmentMetadata,
} from "../src/utils/attachmentValidation.js";
import { getPrivateFilePath } from "../src/utils/privateStorage.js";
import { validateTaskCreate, validateTaskUpdate } from "../src/validators/taskValidators.js";
import {
  validateChecklistCreate,
  validateChecklistUpdate,
  validateCommentCreate,
  validateCommentUpdate,
  validateSubtaskCreate,
  validateSubtaskUpdate,
} from "../src/validators/taskDetailValidators.js";
import { validateProjectCreate, validateProjectUpdate } from "../src/validators/projectValidators.js";
import { validateAnalyticsRange } from "../src/validators/analyticsValidators.js";
import {
  validateTemplateCreate,
  validateTemplateTaskCreate,
  validateTemplateUpdate,
} from "../src/validators/taskTemplateValidators.js";
import { nextRecurringDate } from "../src/utils/taskRecurrence.js";
import {
  validateManualTimeEntry,
  validateTimerStart,
} from "../src/validators/timeEntryValidators.js";

const TEST_MONGODB_URI = process.env.TEST_MONGODB_URI;
process.env.JWT_SECRET ||= "devtrack-test-secret-that-is-at-least-32-characters";

async function startServer() {
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  return server;
}

function closeServer(server) {
  return new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
}

function request(server, path, { method = "GET", body, token } = {}) {
  const { port } = server.address();
  const payload = body === undefined ? undefined : JSON.stringify(body);

  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        host: "127.0.0.1",
        port,
        path,
        method,
        headers: {
          ...(payload && { "content-type": "application/json" }),
          ...(payload && { "content-length": Buffer.byteLength(payload) }),
          ...(token && { authorization: `Bearer ${token}` }),
        },
      },
      (res) => {
        let responseBody = "";
        res.setEncoding("utf8");
        res.on("data", (chunk) => {
          responseBody += chunk;
        });
        res.on("end", () => {
          try {
            resolve({
              status: res.statusCode,
              body: JSON.parse(responseBody),
            });
          } catch (error) {
            reject(error);
          }
        });
      },
    );

    req.on("error", reject);
    if (payload) req.write(payload);
    req.end();
  });
}

function requestMultipart(server, path, { filename, mimetype, contents, token }) {
  const { port } = server.address();
  const boundary = `----devtrack-${randomUUID()}`;
  const payload = Buffer.concat([
    Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: ${mimetype}\r\n\r\n`,
    ),
    contents,
    Buffer.from(`\r\n--${boundary}--\r\n`),
  ]);
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        host: "127.0.0.1",
        port,
        path,
        method: "POST",
        headers: {
          "content-type": `multipart/form-data; boundary=${boundary}`,
          "content-length": payload.length,
          ...(token && { authorization: `Bearer ${token}` }),
        },
      },
      (res) => {
        const chunks = [];
        res.on("data", (chunk) => chunks.push(chunk));
        res.on("end", () => {
          const responseBody = Buffer.concat(chunks).toString("utf8");
          try {
            resolve({ status: res.statusCode, body: JSON.parse(responseBody) });
          } catch {
            resolve({ status: res.statusCode, body: responseBody });
          }
        });
      },
    );
    req.on("error", reject);
    req.end(payload);
  });
}

function requestRaw(server, path, { method = "GET", token } = {}) {
  const { port } = server.address();
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        host: "127.0.0.1",
        port,
        path,
        method,
        ...(token && { headers: { authorization: `Bearer ${token}` } }),
      },
      (res) => {
        const chunks = [];
        res.on("data", (chunk) => chunks.push(chunk));
        res.on("end", () => resolve({
          status: res.statusCode,
          headers: res.headers,
          body: Buffer.concat(chunks),
        }));
      },
    );
    req.on("error", reject);
    req.end();
  });
}

function validate(validator, body, query) {
  const req = { body, query };
  let statusCode = 200;
  let responseBody;
  let nextCalled = false;
  const res = {
    status(code) {
      statusCode = code;
      return this;
    },
    json(payload) {
      responseBody = payload;
      return this;
    },
  };

  validator(req, res, () => {
    nextCalled = true;
  });
  return { req, statusCode, responseBody, nextCalled };
}

test("new tasks default to medium priority while retaining the existing todo status", async () => {
  const task = new Task({
    title: "Default priority",
    project: new mongoose.Types.ObjectId(),
    owner: new mongoose.Types.ObjectId(),
  });

  assert.equal(task.priority, "medium");
  assert.equal(task.status, "todo");
  assert.equal(task.completedAt, null);
  assert.equal(task.startDate, null);
  assert.deepEqual(task.dependencies, []);
  task.checklist.push({ title: "First item", completed: true });
  task.checklist.push({ title: "Second item", completed: false });
  assert.equal(task.checklistProgress, 50);
  await task.validate();
});

test("attachment validation checks allowed extensions, matching MIME types, size and file content", () => {
  const pdf = { originalname: "spec.pdf", mimetype: "application/pdf" };
  assert.equal(validateAttachmentContent(pdf, Buffer.from("%PDF-1.7\n")), null);
  assert.equal(
    validateAttachmentContent(
      { originalname: "image.png", mimetype: "image/png" },
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    ),
    null,
  );
  assert.equal(
    validateAttachmentContent(
      { originalname: "photo.jpg", mimetype: "image/jpeg" },
      Buffer.from([0xff, 0xd8, 0xff, 0x00]),
    ),
    null,
  );
  assert.equal(
    validateAttachmentContent(
      { originalname: "notes.txt", mimetype: "text/plain" },
      Buffer.from("Plain UTF-8 notes"),
    ),
    null,
  );
  assert.match(validateAttachmentContent(pdf, Buffer.from("not a PDF")), /signature/);
  assert.match(
    validateAttachmentContent(
      { originalname: "fake.exe", mimetype: "application/octet-stream" },
      Buffer.from("content"),
    ),
    /Only matching/,
  );
  assert.match(
    validateAttachmentContent(
      { originalname: "bad.txt", mimetype: "text/plain" },
      Buffer.from([0xff, 0xfe, 0x00]),
    ),
    /UTF-8/,
  );
  assert.match(
    validateAttachmentMetadata({
      originalname: "large.pdf",
      mimetype: "application/pdf",
      size: 5 * 1024 * 1024 + 1,
    }),
    /5 MiB/,
  );
  assert.equal(sanitizeAttachmentName("../../private\\notes.txt"), "notes.txt");
  assert.equal(getPrivateFilePath("../outside"), null);
});

test("task detail validators accept valid items and reject invalid checklist and comment input", () => {
  const subtask = validate(validateSubtaskCreate, {
    title: "Review API",
    description: "Check the response codes",
  });
  assert.equal(subtask.nextCalled, true);
  assert.deepEqual(subtask.req.validatedSubtask, {
    title: "Review API",
    description: "Check the response codes",
  });
  const subtaskStatus = validate(validateSubtaskUpdate, { status: "done" });
  assert.equal(subtaskStatus.nextCalled, true);
  assert.deepEqual(subtaskStatus.req.validatedSubtask, { status: "done" });
  assert.equal(validate(validateSubtaskUpdate, { status: "blocked" }).statusCode, 400);

  const checklist = validate(validateChecklistCreate, { title: "Write tests" });
  assert.equal(checklist.nextCalled, true);
  assert.deepEqual(checklist.req.validatedChecklistItem, { title: "Write tests" });
  assert.equal(validate(validateChecklistUpdate, { completed: "yes" }).statusCode, 400);

  const comment = validate(validateCommentCreate, { body: "Looks good." });
  assert.equal(comment.nextCalled, true);
  assert.deepEqual(comment.req.validatedComment, { body: "Looks good." });
  assert.equal(validate(validateCommentUpdate, { body: " " }).statusCode, 400);
});

test("task and project validators accept schedule data and reject invalid ranges or milestones", () => {
  const projectId = new mongoose.Types.ObjectId().toString();
  const validTask = validate(validateTaskCreate, {
    title: "Scheduled task",
    projectId,
    startDate: "2030-01-01",
    dueDate: "2030-01-05",
    dependencies: [],
  });
  assert.equal(validTask.nextCalled, true);
  assert.equal(validTask.req.validatedTask.startDate.toISOString(), "2030-01-01T00:00:00.000Z");
  assert.deepEqual(validTask.req.validatedTask.dependencies, []);

  const invalidTaskRange = validate(validateTaskCreate, {
    title: "Invalid schedule",
    projectId,
    startDate: "2030-01-06",
    dueDate: "2030-01-05",
  });
  assert.equal(invalidTaskRange.statusCode, 400);

  const invalidTaskUpdate = validate(validateTaskUpdate, { dependencies: ["not-an-id"] });
  assert.equal(invalidTaskUpdate.statusCode, 400);

  const validProject = validate(validateProjectCreate, {
    name: "Scheduled project",
    startDate: "2030-01-01",
    dueDate: "2030-02-01",
    milestones: [{ name: "Kickoff", date: "2030-01-10" }],
  });
  assert.equal(validProject.nextCalled, true);
  assert.equal(validProject.req.validatedProject.milestones[0].name, "Kickoff");

  const invalidProjectRange = validate(validateProjectCreate, {
    name: "Invalid schedule",
    startDate: "2030-02-02",
    dueDate: "2030-02-01",
  });
  assert.equal(invalidProjectRange.statusCode, 400);

  const invalidMilestone = validate(validateProjectUpdate, {
    milestones: [{ name: "", date: "2030-01-10" }],
  });
  assert.equal(invalidMilestone.statusCode, 400);
});

test("analytics date range validator defaults to 30 days and rejects unsupported ranges", () => {
  const defaultRange = validate(validateAnalyticsRange, undefined, {});
  assert.equal(defaultRange.nextCalled, true);
  assert.equal(defaultRange.req.analyticsRange, "30d");

  const supportedRange = validate(validateAnalyticsRange, undefined, { range: "12m" });
  assert.equal(supportedRange.nextCalled, true);
  assert.equal(supportedRange.req.analyticsRange, "12m");

  const invalidRange = validate(validateAnalyticsRange, undefined, { range: "all" });
  assert.equal(invalidRange.statusCode, 400);
  assert.equal(invalidRange.nextCalled, false);
});

test("task create and update validators accept valid priorities and reject invalid values", () => {
  const projectId = new mongoose.Types.ObjectId().toString();
  const create = validate(validateTaskCreate, {
    title: "Valid task",
    projectId,
    priority: "urgent",
  });
  assert.equal(create.nextCalled, true);
  assert.equal(create.req.validatedTask.priority, "urgent");

  const invalidCreate = validate(validateTaskCreate, {
    title: "Invalid task",
    projectId,
    priority: "critical",
  });
  assert.equal(invalidCreate.statusCode, 400);
  assert.equal(invalidCreate.nextCalled, false);

  const update = validate(validateTaskUpdate, { priority: "high", status: "done" });
  assert.equal(update.nextCalled, true);
  assert.deepEqual(update.req.validatedTask, { priority: "high", status: "done" });

  const invalidUpdate = validate(validateTaskUpdate, { priority: "critical" });
  assert.equal(invalidUpdate.statusCode, 400);
  assert.equal(invalidUpdate.nextCalled, false);

  const withEstimate = validate(validateTaskCreate, {
    title: "Estimated task",
    projectId,
    estimatedMinutes: 45,
  });
  assert.equal(withEstimate.nextCalled, true);
  assert.equal(withEstimate.req.validatedTask.estimatedMinutes, 45);
  assert.equal(validate(validateTaskUpdate, { estimatedMinutes: -1 }).statusCode, 400);
  assert.equal(validate(validateTaskUpdate, { estimatedMinutes: 1.5 }).statusCode, 400);
  assert.equal(validate(validateTaskUpdate, { estimatedMinutes: null }).nextCalled, true);
});

test("time tracking validates timestamps and enforces a unique active timer index", () => {
  const start = validate(validateTimerStart, { description: "  Planning  " });
  assert.equal(start.nextCalled, true);
  assert.deepEqual(start.req.validatedTimeEntry, { description: "Planning" });
  assert.equal(validate(validateTimerStart, { active: true }).statusCode, 400);

  const end = new Date(Date.now() - 1000).toISOString();
  const began = new Date(Date.now() - 61000).toISOString();
  const manual = validate(validateManualTimeEntry, {
    startedAt: began,
    endedAt: end,
    description: "Review work",
  });
  assert.equal(manual.nextCalled, true);
  assert.equal(manual.req.validatedTimeEntry.durationSeconds, 60);
  assert.equal(
    validate(validateManualTimeEntry, {
      startedAt: end,
      endedAt: began,
    }).statusCode,
    400,
  );
  assert.equal(
    validate(validateManualTimeEntry, {
      startedAt: "2030-02-31T10:00:00.000Z",
      endedAt: "2030-03-01T10:00:00.000Z",
    }).statusCode,
    400,
  );
  assert.equal(
    validate(validateManualTimeEntry, {
      startedAt: began,
      endedAt: new Date(Date.now() + 60_000).toISOString(),
    }).statusCode,
    400,
  );

  const activeTimerIndex = TimeEntry.schema.indexes().find(([, options]) =>
    options.unique && options.partialFilterExpression?.active === true,
  );
  assert.ok(activeTimerIndex, "one active time entry per owner must be enforced by a unique partial index");
});

test("recurrence and task template validators enforce supported schedules and ownership inputs", () => {
  const projectId = new mongoose.Types.ObjectId().toString();
  const recurrence = validate(validateTaskCreate, {
    title: "Weekly report",
    projectId,
    recurrence: { enabled: true, frequency: "weekly" },
  });
  assert.equal(recurrence.nextCalled, true);
  assert.deepEqual(recurrence.req.validatedTask.recurrence, { enabled: true, frequency: "weekly" });
  assert.equal(
    validate(validateTaskCreate, {
      title: "Invalid recurrence",
      projectId,
      recurrence: { enabled: true, frequency: "yearly" },
    }).statusCode,
    400,
  );
  assert.equal(
    validate(validateTaskUpdate, { recurrence: { enabled: false } }).nextCalled,
    true,
  );

  const template = validate(validateTemplateCreate, {
    name: "Weekly report",
    title: "Prepare report",
    priority: "high",
    recurrence: { enabled: true, frequency: "weekly" },
  });
  assert.equal(template.nextCalled, true);
  assert.equal(template.req.validatedTemplate.recurrence.frequency, "weekly");
  assert.equal(validate(validateTemplateUpdate, { recurrence: { enabled: true } }).statusCode, 400);

  const taskFromTemplate = validate(validateTemplateTaskCreate, {
    projectId,
    startDate: "2030-01-01",
    dueDate: "2030-01-05",
  });
  assert.equal(taskFromTemplate.nextCalled, true);
  assert.equal(validate(validateTemplateTaskCreate, { projectId, startDate: "2030-02-02", dueDate: "2030-02-01" }).statusCode, 400);

  assert.equal(
    nextRecurringDate(new Date("2032-01-31T12:00:00.000Z"), "monthly").toISOString(),
    "2032-02-29T12:00:00.000Z",
  );
  assert.equal(
    nextRecurringDate(new Date("2030-03-01T00:00:00.000Z"), "daily").toISOString(),
    "2030-03-02T00:00:00.000Z",
  );
  assert.ok(TaskTemplate.schema.indexes().some(([keys, options]) => keys.owner && keys.name && options.unique));
});

test("health endpoint remains available", async () => {
  const server = await startServer();

  try {
    const response = await request(server, "/api/health");
    assert.equal(response.status, 200);
    assert.deepEqual(response.body, {
      status: "success",
      message: "DevTrack API is running",
    });
  } finally {
    await closeServer(server);
  }
});

test("registration validates input before using the database", async () => {
  const server = await startServer();

  try {
    const response = await request(server, "/api/auth/register", {
      method: "POST",
      body: { name: " ", email: "not-an-email", password: "short" },
    });
    assert.equal(response.status, 400);
    assert.equal(response.body.status, "error");
  } finally {
    await closeServer(server);
  }
});

test("project routes require authentication", async () => {
  const server = await startServer();

  try {
    const response = await request(server, "/api/projects");
    assert.equal(response.status, 401);
  } finally {
    await closeServer(server);
  }
});

test("task routes require authentication", async () => {
  const server = await startServer();

  try {
    const response = await request(server, "/api/tasks");
    assert.equal(response.status, 401);
    const detailResponse = await request(server, `/api/tasks/${new mongoose.Types.ObjectId()}/comments`);
    assert.equal(detailResponse.status, 401);
    const attachmentResponse = await request(server, `/api/tasks/${new mongoose.Types.ObjectId()}/attachments`);
    assert.equal(attachmentResponse.status, 401);
    const templateResponse = await request(server, "/api/task-templates");
    assert.equal(templateResponse.status, 401);
  } finally {
    await closeServer(server);
  }
});

test("analytics overview route requires authentication", async () => {
  const server = await startServer();

  try {
    const response = await request(server, "/api/analytics/overview");
    assert.equal(response.status, 401);
  } finally {
    await closeServer(server);
  }
});

test(
  "registration, login, and protected profile work with an isolated MongoDB test database",
  { skip: !TEST_MONGODB_URI && "Set TEST_MONGODB_URI to an isolated MongoDB test database" },
  async (t) => {
    await connectDatabase(TEST_MONGODB_URI);
    const server = await startServer();

    t.after(async () => {
      await closeServer(server);
      await mongoose.disconnect();
    });

    const email = `devtrack-${randomUUID()}@example.test`;
    const password = "correct-horse-battery-42";

    await t.test("registers a user without returning a password", async () => {
      const response = await request(server, "/api/auth/register", {
        method: "POST",
        body: { name: "Test User", email, password },
      });

      assert.equal(response.status, 201);
      assert.equal(response.body.status, "success");
      assert.equal(response.body.data.user.email, email);
      assert.ok(response.body.data.token);
      assert.equal("password" in response.body.data.user, false);
      assert.equal("passwordHash" in response.body.data.user, false);
    });

    await t.test("rejects a duplicate email", async () => {
      const response = await request(server, "/api/auth/register", {
        method: "POST",
        body: { name: "Test User", email, password },
      });

      assert.equal(response.status, 409);
    });

    await t.test("logs in with the correct password", async () => {
      const response = await request(server, "/api/auth/login", {
        method: "POST",
        body: { email, password },
      });

      assert.equal(response.status, 200);
      assert.ok(response.body.data.token);
      assert.equal(response.body.data.user.email, email);
    });

    await t.test("requires a token and returns the authenticated profile", async () => {
      const unauthorized = await request(server, "/api/auth/me");
      assert.equal(unauthorized.status, 401);

      const loginResponse = await request(server, "/api/auth/login", {
        method: "POST",
        body: { email, password },
      });
      const response = await request(server, "/api/auth/me", {
        token: loginResponse.body.data.token,
      });

      assert.equal(response.status, 200);
      assert.equal(response.body.data.user.email, email);
      assert.equal("passwordHash" in response.body.data.user, false);
    });

    await t.test("returns date-filtered analytics for the authenticated owner", async () => {
      const loginResponse = await request(server, "/api/auth/login", {
        method: "POST",
        body: { email, password },
      });
      const response = await request(server, "/api/analytics/overview?range=7d", {
        token: loginResponse.body.data.token,
      });

      assert.equal(response.status, 200);
      assert.equal(response.body.data.range, "7d");
      assert.equal(typeof response.body.data.metrics.totalProjects, "number");
      assert.equal(typeof response.body.data.metrics.totalTasks, "number");
      assert.ok(Array.isArray(response.body.data.statusDistribution));
      assert.ok(Array.isArray(response.body.data.priorityDistribution));
      assert.ok(Array.isArray(response.body.data.weeklyProductivity));
      assert.ok(Array.isArray(response.body.data.monthlyProductivity));
      assert.ok(Array.isArray(response.body.data.projectProgress));
      assert.ok(Array.isArray(response.body.data.upcomingDeadlines));
      assert.ok(Array.isArray(response.body.data.recentActivity));
    });

    await t.test("supports owner-scoped project CRUD, search, and status filtering", async () => {
      const ownerLogin = await request(server, "/api/auth/login", {
        method: "POST",
        body: { email, password },
      });
      const ownerToken = ownerLogin.body.data.token;

      const created = await request(server, "/api/projects", {
        method: "POST",
        token: ownerToken,
        body: {
          name: "Website Refresh",
          description: "Redesign project",
          status: "active",
        },
      });
      assert.equal(created.status, 201);
      const projectId = created.body.data.project._id;

      const invalid = await request(server, "/api/projects", {
        method: "POST",
        token: ownerToken,
        body: { name: "", status: "unknown" },
      });
      assert.equal(invalid.status, 400);

      const filtered = await request(server, "/api/projects?search=website&status=active", {
        token: ownerToken,
      });
      assert.equal(filtered.status, 200);
      assert.equal(filtered.body.data.projects.length, 1);
      assert.equal(filtered.body.data.projects[0]._id, projectId);

      const invalidId = await request(server, "/api/projects/not-an-id", {
        token: ownerToken,
      });
      assert.equal(invalidId.status, 400);

      const ownerTwoEmail = `devtrack-${randomUUID()}@example.test`;
      const ownerTwo = await request(server, "/api/auth/register", {
        method: "POST",
        body: { name: "Second User", email: ownerTwoEmail, password },
      });
      const otherToken = ownerTwo.body.data.token;

      const hidden = await request(server, `/api/projects/${projectId}`, {
        token: otherToken,
      });
      assert.equal(hidden.status, 404);

      const updated = await request(server, `/api/projects/${projectId}`, {
        method: "PATCH",
        token: ownerToken,
        body: { status: "completed" },
      });
      assert.equal(updated.status, 200);
      assert.equal(updated.body.data.project.status, "completed");

      const otherUpdate = await request(server, `/api/projects/${projectId}`, {
        method: "PATCH",
        token: otherToken,
        body: { name: "Stolen project" },
      });
      assert.equal(otherUpdate.status, 404);

      const deleted = await request(server, `/api/projects/${projectId}`, {
        method: "DELETE",
        token: ownerToken,
      });
      assert.equal(deleted.status, 200);

      const missingAfterDelete = await request(server, `/api/projects/${projectId}`, {
        token: ownerToken,
      });
      assert.equal(missingAfterDelete.status, 404);
    });

    await t.test("supports task CRUD and enforces project and user ownership", async () => {
      const ownerLogin = await request(server, "/api/auth/login", {
        method: "POST",
        body: { email, password },
      });
      const ownerToken = ownerLogin.body.data.token;
      const projectResponse = await request(server, "/api/projects", {
        method: "POST",
        token: ownerToken,
        body: {
          name: "Task Test Project",
          startDate: "2030-01-01",
          dueDate: "2030-02-01",
          milestones: [{ name: "Kickoff", date: "2030-01-10" }],
        },
      });
      const projectId = projectResponse.body.data.project._id;
      assert.equal(projectResponse.body.data.project.milestones.length, 1);

      const invalidProjectSchedule = await request(server, `/api/projects/${projectId}`, {
        method: "PATCH",
        token: ownerToken,
        body: { startDate: "2030-02-02" },
      });
      assert.equal(invalidProjectSchedule.status, 400);

      const updatedMilestones = await request(server, `/api/projects/${projectId}`, {
        method: "PATCH",
        token: ownerToken,
        body: { milestones: [{ name: "Launch", date: "2030-01-31", completed: true }] },
      });
      assert.equal(updatedMilestones.status, 200);
      assert.equal(updatedMilestones.body.data.project.milestones[0].name, "Launch");

      const invalid = await request(server, "/api/tasks", {
        method: "POST",
        token: ownerToken,
        body: { title: "Bad task", projectId, status: "unknown" },
      });
      assert.equal(invalid.status, 400);

      const created = await request(server, "/api/tasks", {
        method: "POST",
        token: ownerToken,
        body: {
          title: "Ship API",
          description: "Finish endpoints",
          projectId,
          startDate: "2030-01-10",
          dueDate: "2030-01-15",
          estimatedMinutes: 120,
        },
      });
      assert.equal(created.status, 201);
      const taskId = created.body.data.task._id;
      assert.equal(created.body.data.task.priority, "medium");
      assert.equal(created.body.data.task.estimatedMinutes, 120);
      assert.equal(created.body.data.task.startDate, "2030-01-10T00:00:00.000Z");
      assert.deepEqual(created.body.data.task.dependencies, []);
      assert.equal(created.body.data.task.checklistProgress, 0);

      const checklistFirst = await request(server, `/api/tasks/${taskId}/checklist`, {
        method: "POST",
        token: ownerToken,
        body: { title: "Write tests" },
      });
      assert.equal(checklistFirst.status, 201);
      assert.equal(checklistFirst.body.data.checklistProgress, 0);

      const checklistSecond = await request(server, `/api/tasks/${taskId}/checklist`, {
        method: "POST",
        token: ownerToken,
        body: { title: "Review changes" },
      });
      assert.equal(checklistSecond.status, 201);
      const checklistProgress = await request(
        server,
        `/api/tasks/${taskId}/checklist/${checklistFirst.body.data.item._id}`,
        { method: "PATCH", token: ownerToken, body: { completed: true } },
      );
      assert.equal(checklistProgress.status, 200);
      assert.equal(checklistProgress.body.data.checklistProgress, 50);

      const createdSubtask = await request(server, `/api/tasks/${taskId}/subtasks`, {
        method: "POST",
        token: ownerToken,
        body: { title: "Review API contract" },
      });
      assert.equal(createdSubtask.status, 201);
      const subtaskId = createdSubtask.body.data.subtask._id;
      const listedSubtasks = await request(server, `/api/tasks/${taskId}/subtasks`, {
        token: ownerToken,
      });
      assert.equal(listedSubtasks.status, 200);
      assert.equal(listedSubtasks.body.data.subtasks.length, 1);
      const completedSubtask = await request(server, `/api/tasks/${taskId}/subtasks/${subtaskId}`, {
        method: "PATCH",
        token: ownerToken,
        body: { status: "done" },
      });
      assert.equal(completedSubtask.status, 200);
      assert.ok(completedSubtask.body.data.subtask.completedAt);

      const invalidDateRange = await request(server, "/api/tasks", {
        method: "POST",
        token: ownerToken,
        body: {
          title: "Invalid schedule",
          projectId,
          startDate: "2030-01-16",
          dueDate: "2030-01-15",
        },
      });
      assert.equal(invalidDateRange.status, 400);

      const successor = await request(server, "/api/tasks", {
        method: "POST",
        token: ownerToken,
        body: {
          title: "Review API",
          projectId,
          startDate: "2030-01-15",
          dueDate: "2030-01-20",
          dependencies: [taskId],
        },
      });
      assert.equal(successor.status, 201);
      const successorId = successor.body.data.task._id;

      const circularDependency = await request(server, `/api/tasks/${taskId}`, {
        method: "PATCH",
        token: ownerToken,
        body: { dependencies: [successorId] },
      });
      assert.equal(circularDependency.status, 400);
      assert.match(circularDependency.body.message, /cycle/);

      const invalidUpdatedRange = await request(server, `/api/tasks/${taskId}`, {
        method: "PATCH",
        token: ownerToken,
        body: { startDate: "2030-01-16" },
      });
      assert.equal(invalidUpdatedRange.status, 400);

      const listed = await request(server, `/api/tasks?projectId=${projectId}`, {
        token: ownerToken,
      });
      assert.equal(listed.status, 200);
      assert.equal(listed.body.data.tasks.length, 2);
      assert.ok(listed.body.data.tasks.some((task) => task._id === taskId));

      const retrieved = await request(server, `/api/tasks/${taskId}`, {
        token: ownerToken,
      });
      assert.equal(retrieved.status, 200);
      assert.equal(retrieved.body.data.task.title, "Ship API");

      const invalidId = await request(server, "/api/tasks/invalid-id", {
        token: ownerToken,
      });
      assert.equal(invalidId.status, 400);

      const updated = await request(server, `/api/tasks/${taskId}`, {
        method: "PATCH",
        token: ownerToken,
        body: { status: "in-progress", title: "Ship DevTrack API" },
      });
      assert.equal(updated.status, 200);
      assert.equal(updated.body.data.task.status, "in-progress");

      const createdComment = await request(server, `/api/tasks/${taskId}/comments`, {
        method: "POST",
        token: ownerToken,
        body: { body: "Implementation is underway." },
      });
      assert.equal(createdComment.status, 201);
      const commentId = createdComment.body.data.comment._id;
      const updatedComment = await request(server, `/api/tasks/${taskId}/comments/${commentId}`, {
        method: "PATCH",
        token: ownerToken,
        body: { body: "Implementation is underway and tested." },
      });
      assert.equal(updatedComment.status, 200);
      assert.equal(updatedComment.body.data.comment.author.name, "Test User");

      const activityResponse = await request(server, `/api/tasks/${taskId}/activity`, {
        token: ownerToken,
      });
      assert.equal(activityResponse.status, 200);
      const activityActions = activityResponse.body.data.activity.map((item) => item.action);
      assert.ok(activityActions.includes("task.created"));
      assert.ok(activityActions.includes("task.status_changed"));
      assert.ok(activityActions.includes("checklist.created"));
      assert.ok(activityActions.includes("checklist.completed"));
      assert.ok(activityActions.includes("comment.created"));
      assert.ok(activityActions.includes("comment.updated"));
      assert.equal(activityResponse.body.data.activity[0].actor.name, "Test User");

      const deletedChecklistItem = await request(
        server,
        `/api/tasks/${taskId}/checklist/${checklistSecond.body.data.item._id}`,
        { method: "DELETE", token: ownerToken },
      );
      assert.equal(deletedChecklistItem.status, 200);
      const deletedSubtask = await request(server, `/api/tasks/${taskId}/subtasks/${subtaskId}`, {
        method: "DELETE",
        token: ownerToken,
      });
      assert.equal(deletedSubtask.status, 200);
      const deletedComment = await request(server, `/api/tasks/${taskId}/comments/${commentId}`, {
        method: "DELETE",
        token: ownerToken,
      });
      assert.equal(deletedComment.status, 200);

      const dateFiltered = await request(
        server,
        `/api/tasks?projectId=${projectId}&from=2030-01-14&to=2030-01-15&status=in-progress`,
        { token: ownerToken },
      );
      assert.equal(dateFiltered.status, 200);
      assert.equal(dateFiltered.body.data.tasks.length, 1);
      assert.equal(dateFiltered.body.data.tasks[0]._id, taskId);

      const priorityUpdated = await request(server, `/api/tasks/${taskId}`, {
        method: "PATCH",
        token: ownerToken,
        body: { priority: "urgent" },
      });
      assert.equal(priorityUpdated.status, 200);
      assert.equal(priorityUpdated.body.data.task.priority, "urgent");

      const deadlineUpdated = await request(server, `/api/tasks/${taskId}`, {
        method: "PATCH",
        token: ownerToken,
        body: { dueDate: "2030-01-16" },
      });
      assert.equal(deadlineUpdated.status, 200);
      const updatedActivity = await request(server, `/api/tasks/${taskId}/activity`, {
        token: ownerToken,
      });
      const updatedActions = updatedActivity.body.data.activity.map((item) => item.action);
      assert.ok(updatedActions.includes("task.priority_changed"));
      assert.ok(updatedActions.includes("task.deadline_changed"));

      const completed = await request(server, `/api/tasks/${taskId}`, {
        method: "PATCH",
        token: ownerToken,
        body: { status: "done" },
      });
      assert.equal(completed.status, 200);
      assert.ok(completed.body.data.task.completedAt);

      const reopened = await request(server, `/api/tasks/${taskId}`, {
        method: "PATCH",
        token: ownerToken,
        body: { status: "todo" },
      });
      assert.equal(reopened.status, 200);
      assert.equal(reopened.body.data.task.completedAt, null);

      const recurrenceEnabled = await request(server, `/api/tasks/${taskId}`, {
        method: "PATCH",
        token: ownerToken,
        body: { recurrence: { enabled: true, frequency: "weekly" } },
      });
      assert.equal(recurrenceEnabled.status, 200);
      const recurringCompleted = await request(server, `/api/tasks/${taskId}`, {
        method: "PATCH",
        token: ownerToken,
        body: { status: "done" },
      });
      assert.equal(recurringCompleted.status, 200);
      const recurringTasks = await request(server, `/api/tasks?projectId=${projectId}&sort=dueDate&order=asc`, {
        token: ownerToken,
      });
      const nextOccurrence = recurringTasks.body.data.tasks.find(
        (task) => task._id !== taskId && task.recurrenceSeries === taskId,
      );
      assert.ok(nextOccurrence);
      assert.equal(nextOccurrence.recurrenceNumber, 1);
      assert.equal(nextOccurrence.status, "todo");
      assert.equal(nextOccurrence.dueDate, "2030-01-23T00:00:00.000Z");
      await request(server, `/api/tasks/${taskId}`, {
        method: "PATCH",
        token: ownerToken,
        body: { status: "done" },
      });
      const afterRepeat = await request(server, `/api/tasks?projectId=${projectId}&search=DevTrack&priority=urgent&sort=priority`, {
        token: ownerToken,
      });
      assert.equal(afterRepeat.status, 200);
      assert.equal(afterRepeat.body.data.tasks.length, 2);
      assert.equal(
        recurringTasks.body.data.tasks.filter((task) => task.recurrenceSeries === taskId).length,
        2,
      );
      const invalidSort = await request(server, "/api/tasks?sort=unknown", { token: ownerToken });
      assert.equal(invalidSort.status, 400);
      const invalidSearch = await request(server, "/api/tasks?search=%20%20", { token: ownerToken });
      assert.equal(invalidSearch.status, 400);

      const invalidPriority = await request(server, `/api/tasks/${taskId}`, {
        method: "PATCH",
        token: ownerToken,
        body: { priority: "critical" },
      });
      assert.equal(invalidPriority.status, 400);

      const otherUserEmail = `devtrack-${randomUUID()}@example.test`;
      const otherUser = await request(server, "/api/auth/register", {
        method: "POST",
        body: { name: "Other Owner", email: otherUserEmail, password },
      });
      const otherToken = otherUser.body.data.token;

      const startedTimer = await request(server, `/api/tasks/${taskId}/time/start`, {
        method: "POST",
        token: ownerToken,
        body: {},
      });
      assert.equal(startedTimer.status, 201);
      assert.equal(startedTimer.body.data.entry.active, true);

      const activeTimerList = await request(server, `/api/tasks/${taskId}/time`, {
        token: ownerToken,
      });
      assert.equal(activeTimerList.status, 200);
      assert.equal(typeof activeTimerList.body.data.entries[0].elapsedSeconds, "number");
      assert.equal(activeTimerList.body.data.estimatedMinutes, 120);

      const overlappingTimer = await request(server, `/api/tasks/${successorId}/time/start`, {
        method: "POST",
        token: ownerToken,
        body: {},
      });
      assert.equal(overlappingTimer.status, 409);

      const otherUserTime = await request(server, `/api/tasks/${taskId}/time`, {
        token: otherToken,
      });
      assert.equal(otherUserTime.status, 404);
      const otherUserTimer = await request(server, `/api/tasks/${taskId}/time/start`, {
        method: "POST",
        token: otherToken,
        body: {},
      });
      assert.equal(otherUserTimer.status, 404);

      const createdTemplate = await request(server, "/api/task-templates", {
        method: "POST",
        token: ownerToken,
        body: {
          name: "Release checklist",
          title: "Complete release checklist",
          description: "Verify the release",
          priority: "high",
          estimatedMinutes: 30,
          recurrence: { enabled: true, frequency: "monthly" },
        },
      });
      assert.equal(createdTemplate.status, 201);
      const templateId = createdTemplate.body.data.template._id;
      const listedTemplates = await request(server, "/api/task-templates", { token: ownerToken });
      assert.equal(listedTemplates.status, 200);
      assert.equal(listedTemplates.body.data.templates.length, 1);

      const createdFromTemplate = await request(server, `/api/task-templates/${templateId}/tasks`, {
        method: "POST",
        token: ownerToken,
        body: { projectId, startDate: "2030-03-01", dueDate: "2030-03-03" },
      });
      assert.equal(createdFromTemplate.status, 201);
      assert.equal(createdFromTemplate.body.data.task.title, "Complete release checklist");
      assert.equal(createdFromTemplate.body.data.task.estimatedMinutes, 30);
      assert.equal(createdFromTemplate.body.data.task.recurrence.enabled, true);

      const otherTemplate = await request(server, `/api/task-templates/${templateId}`, { token: otherToken });
      assert.equal(otherTemplate.status, 404);
      const invalidTemplateRecurrence = await request(server, "/api/task-templates", {
        method: "POST",
        token: ownerToken,
        body: {
          name: "Invalid",
          title: "Invalid recurrence",
          recurrence: { enabled: true, frequency: "yearly" },
        },
      });
      assert.equal(invalidTemplateRecurrence.status, 400);

      const stoppedTimer = await request(
        server,
        `/api/tasks/${taskId}/time/${startedTimer.body.data.entry._id}/stop`,
        { method: "POST", token: ownerToken, body: {} },
      );
      assert.equal(stoppedTimer.status, 200);
      assert.equal(stoppedTimer.body.data.entry.active, false);
      assert.ok(stoppedTimer.body.data.entry.endedAt);
      const stoppedAgain = await request(
        server,
        `/api/tasks/${taskId}/time/${startedTimer.body.data.entry._id}/stop`,
        { method: "POST", token: ownerToken, body: {} },
      );
      assert.equal(stoppedAgain.status, 409);

      const manualTime = await request(server, `/api/tasks/${taskId}/time/manual`, {
        method: "POST",
        token: ownerToken,
        body: {
          startedAt: new Date(Date.now() - 61000).toISOString(),
          endedAt: new Date(Date.now() - 1000).toISOString(),
          description: "Earlier review",
        },
      });
      assert.equal(manualTime.status, 201);
      assert.equal(manualTime.body.data.entry.durationSeconds, 60);
      const listedTime = await request(server, `/api/tasks/${taskId}/time`, {
        token: ownerToken,
      });
      assert.equal(listedTime.body.data.entries.length, 2);
      assert.ok(listedTime.body.data.totalSeconds >= 60);
      const timeActivity = await request(server, `/api/tasks/${taskId}/activity`, {
        token: ownerToken,
      });
      const timeActions = timeActivity.body.data.activity.map((item) => item.action);
      assert.ok(timeActions.includes("time.started"));
      assert.ok(timeActions.includes("time.stopped"));
      assert.ok(timeActions.includes("time.manual"));

      const upload = await requestMultipart(server, `/api/tasks/${taskId}/attachments`, {
        token: ownerToken,
        filename: "notes.txt",
        mimetype: "text/plain",
        contents: Buffer.from("Private task notes"),
      });
      assert.equal(upload.status, 201);
      const attachment = upload.body.data.attachment;
      assert.equal(attachment.originalName, "notes.txt");
      assert.equal("storageKey" in attachment, false);

      const downloaded = await requestRaw(
        server,
        `/api/tasks/${taskId}/attachments/${attachment._id}`,
        { token: ownerToken },
      );
      assert.equal(downloaded.status, 200);
      assert.equal(downloaded.body.toString("utf8"), "Private task notes");
      assert.match(downloaded.headers["content-disposition"], /attachment/);

      const otherDownload = await requestRaw(
        server,
        `/api/tasks/${taskId}/attachments/${attachment._id}`,
        { token: otherToken },
      );
      assert.equal(otherDownload.status, 404);
      const otherDelete = await request(server, `/api/tasks/${taskId}/attachments/${attachment._id}`, {
        method: "DELETE",
        token: otherToken,
      });
      assert.equal(otherDelete.status, 404);

      const invalidUpload = await requestMultipart(server, `/api/tasks/${taskId}/attachments`, {
        token: ownerToken,
        filename: "spoofed.pdf",
        mimetype: "application/pdf",
        contents: Buffer.from("not actually a PDF"),
      });
      assert.equal(invalidUpload.status, 400);

      const deletedAttachment = await request(server, `/api/tasks/${taskId}/attachments/${attachment._id}`, {
        method: "DELETE",
        token: ownerToken,
      });
      assert.equal(deletedAttachment.status, 200);
      console.log("Other user:", otherUser.body.data.user);
      console.log("Other user ID:", otherUser.body.data.user._id);
      const otherAuthoredComment = await TaskComment.create({
        body: "A different author",
        task: taskId,
        owner: created.body.data.task.owner,
        author: otherUser.body.data.user.id,
      });
      const cannotEditOtherComment = await request(
        server,
        `/api/tasks/${taskId}/comments/${otherAuthoredComment._id}`,
        { method: "PATCH", token: ownerToken, body: { body: "Changed by task owner" } },
      );
      assert.equal(cannotEditOtherComment.status, 403);
      const otherUserCannotReadComments = await request(server, `/api/tasks/${taskId}/comments`, {
        token: otherToken,
      });
      assert.equal(otherUserCannotReadComments.status, 404);
      const otherProject = await request(server, "/api/projects", {
        method: "POST",
        token: otherToken,
        body: { name: "Other user's project" },
      });
      const otherProjectId = otherProject.body.data.project._id;

      const otherAnalytics = await request(server, "/api/analytics/overview?range=30d", {
        token: otherToken,
      });
      assert.equal(otherAnalytics.status, 200);
      assert.equal(otherAnalytics.body.data.metrics.totalTasks, 0);
      assert.equal(otherAnalytics.body.data.projectProgress.length, 1);
      assert.equal(otherAnalytics.body.data.projectProgress[0]._id, otherProjectId);

      const otherTask = await request(server, "/api/tasks", {
        method: "POST",
        token: otherToken,
        body: { title: "Private task", projectId: otherProjectId },
      });
      assert.equal(otherTask.status, 201);

      const foreignDependency = await request(server, "/api/tasks", {
        method: "POST",
        token: ownerToken,
        body: {
          title: "Foreign dependency",
          projectId,
          dependencies: [otherTask.body.data.task._id],
        },
      });
      assert.equal(foreignDependency.status, 400);

      const inaccessibleTask = await request(server, `/api/tasks/${taskId}`, {
        token: otherToken,
      });
      assert.equal(inaccessibleTask.status, 404);

      const inaccessibleProjectTask = await request(
        server,
        `/api/tasks?projectId=${otherProjectId}`,
        { token: ownerToken },
      );
      assert.equal(inaccessibleProjectTask.status, 404);

      const moveToOtherProject = await request(server, `/api/tasks/${taskId}`, {
        method: "PATCH",
        token: ownerToken,
        body: { projectId: otherProjectId },
      });
      assert.equal(moveToOtherProject.status, 404);

      const deleted = await request(server, `/api/tasks/${taskId}`, {
        method: "DELETE",
        token: ownerToken,
      });
      assert.equal(deleted.status, 200);

      const missingAfterDelete = await request(server, `/api/tasks/${taskId}`, {
        token: ownerToken,
      });
      assert.equal(missingAfterDelete.status, 404);
    });
  },
);
