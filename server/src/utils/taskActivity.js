import TaskActivity from "../models/TaskActivity.js";

export function recordTaskActivity({ taskId, ownerId, actorId, action, summary, details = null }) {
  return TaskActivity.create({
    task: taskId,
    owner: ownerId,
    actor: actorId,
    action,
    summary,
    details,
  });
}
