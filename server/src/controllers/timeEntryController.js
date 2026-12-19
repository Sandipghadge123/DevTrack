import mongoose from "mongoose";
import TimeEntry from "../models/TimeEntry.js";
import { authorizeTask } from "../utils/taskAccess.js";
import { recordTaskActivity } from "../utils/taskActivity.js";

export async function listTaskTimeEntries(req, res) {
  const task = await authorizeTask(req, res);
  if (!task) return;

  const entries = await TimeEntry.find({ task: task._id, owner: task.owner }).sort({ startedAt: -1 });
  const now = Date.now();
  const data = entries.map((entry) => ({
    ...entry.toJSON(),
    elapsedSeconds: entry.active
      ? Math.max(0, Math.floor((now - entry.startedAt.getTime()) / 1000))
      : entry.durationSeconds,
  }));
  const totalSeconds = data.reduce((total, entry) => total + entry.elapsedSeconds, 0);

  return res.status(200).json({
    status: "success",
    data: {
      entries: data,
      totalSeconds,
      estimatedMinutes: task.estimatedMinutes,
    },
  });
}

export async function startTaskTimer(req, res) {
  const task = await authorizeTask(req, res, "update");
  if (!task) return;

  const existing = await TimeEntry.findOne({ owner: task.owner, active: true });
  if (existing) {
    return res.status(409).json({ status: "error", message: "Stop your active timer before starting another" });
  }

  let entry;
  try {
    entry = await TimeEntry.create({
      ...req.validatedTimeEntry,
      source: "timer",
      active: true,
      startedAt: new Date(),
      task: task._id,
      project: task.project,
      owner: task.owner,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ status: "error", message: "Stop your active timer before starting another" });
    }
    throw error;
  }

  await recordTaskActivity({
    taskId: task._id,
    ownerId: task.owner,
    actorId: req.user._id,
    action: "time.started",
    summary: "Started a task timer",
  });
  return res.status(201).json({ status: "success", data: { entry } });
}

export async function stopTaskTimer(req, res) {
  const task = await authorizeTask(req, res, "update");
  if (!task) return;
  if (!mongoose.isObjectIdOrHexString(req.params.entryId)) {
    return res.status(400).json({ status: "error", message: "Time entry ID is invalid" });
  }

  const current = await TimeEntry.findOne({
    _id: req.params.entryId,
    task: task._id,
    owner: task.owner,
  });
  if (!current) {
    return res.status(404).json({ status: "error", message: "Time entry not found" });
  }
  if (!current.active) {
    return res.status(409).json({ status: "error", message: "This timer has already been stopped" });
  }

  const endedAt = new Date();
  const durationSeconds = Math.max(0, Math.floor((endedAt.getTime() - current.startedAt.getTime()) / 1000));
  const entry = await TimeEntry.findOneAndUpdate(
    { _id: current._id, task: task._id, owner: task.owner, active: true },
    { $set: { endedAt, durationSeconds, active: false } },
    { new: true, runValidators: true },
  );
  if (!entry) {
    return res.status(409).json({ status: "error", message: "This timer has already been stopped" });
  }

  await recordTaskActivity({
    taskId: task._id,
    ownerId: task.owner,
    actorId: req.user._id,
    action: "time.stopped",
    summary: `Stopped a task timer after ${durationSeconds} seconds`,
    details: { durationSeconds },
  });
  return res.status(200).json({ status: "success", data: { entry } });
}

export async function createManualTimeEntry(req, res) {
  const task = await authorizeTask(req, res, "update");
  if (!task) return;

  const entry = await TimeEntry.create({
    ...req.validatedTimeEntry,
    source: "manual",
    active: false,
    task: task._id,
    project: task.project,
    owner: task.owner,
  });
  await recordTaskActivity({
    taskId: task._id,
    ownerId: task.owner,
    actorId: req.user._id,
    action: "time.manual",
    summary: `Added ${entry.durationSeconds} seconds of manual time`,
    details: { durationSeconds: entry.durationSeconds },
  });
  return res.status(201).json({ status: "success", data: { entry } });
}
