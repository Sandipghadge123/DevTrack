import Project from "../models/Project.js";
import Task from "../models/Task.js";

const rangeDays = {
  "7d": 7,
  "30d": 30,
  "90d": 90,
  "12m": 365,
};

function getRangeStart(range, now) {
  const start = new Date(now);
  start.setDate(start.getDate() - rangeDays[range]);
  return start;
}

function recentActivity(tasks, projects) {
  return [
    ...tasks.map((task) => ({
      id: `task-${task._id}`,
      type: "task",
      title: task.title,
      status: task.status,
      projectId: task.project,
      action: task.updatedAt - task.createdAt < 60_000 ? "created" : "updated",
      occurredAt: task.updatedAt,
    })),
    ...projects.map((project) => ({
      id: `project-${project._id}`,
      type: "project",
      title: project.name,
      status: project.status,
      action: project.updatedAt - project.createdAt < 60_000 ? "created" : "updated",
      occurredAt: project.updatedAt,
    })),
  ].sort((a, b) => new Date(b.occurredAt) - new Date(a.occurredAt)).slice(0, 8);
}

export async function getAnalyticsOverview(req, res) {
  const owner = req.user._id;
  const now = new Date();
  const startDate = getRangeStart(req.analyticsRange, now);
  const taskAnalyticsPromise = Task.aggregate([
    { $match: { owner } },
    {
      $addFields: {
        analyticsCompletionDate: { $ifNull: ["$completedAt", "$updatedAt"] },
      },
    },
    {
      $facet: {
        summary: [
          { $match: { createdAt: { $gte: startDate, $lte: now } } },
          {
            $group: {
              _id: null,
              totalTasks: { $sum: 1 },
              completedTasks: { $sum: { $cond: [{ $eq: ["$status", "done"] }, 1, 0] } },
              pendingTasks: { $sum: { $cond: [{ $ne: ["$status", "done"] }, 1, 0] } },
              overdueTasks: {
                $sum: {
                  $cond: [
                    {
                      $and: [
                        { $ne: ["$dueDate", null] },
                        { $lt: ["$dueDate", now] },
                        { $ne: ["$status", "done"] },
                      ],
                    },
                    1,
                    0,
                  ],
                },
              },
            },
          },
        ],
        statuses: [
          { $match: { createdAt: { $gte: startDate, $lte: now } } },
          { $group: { _id: "$status", count: { $sum: 1 } } },
          { $sort: { _id: 1 } },
        ],
        priorities: [
          { $match: { createdAt: { $gte: startDate, $lte: now } } },
          { $group: { _id: { $ifNull: ["$priority", "medium"] }, count: { $sum: 1 } } },
          { $sort: { _id: 1 } },
        ],
        weeklyProductivity: [
          {
            $match: {
              status: "done",
              analyticsCompletionDate: { $gte: startDate, $lte: now },
            },
          },
          {
            $group: {
              _id: { $dateToString: { format: "%Y-%U", date: "$analyticsCompletionDate" } },
              completed: { $sum: 1 },
            },
          },
          { $sort: { _id: 1 } },
        ],
        monthlyProductivity: [
          {
            $match: {
              status: "done",
              analyticsCompletionDate: { $gte: startDate, $lte: now },
            },
          },
          {
            $group: {
              _id: { $dateToString: { format: "%Y-%m", date: "$analyticsCompletionDate" } },
              completed: { $sum: 1 },
            },
          },
          { $sort: { _id: 1 } },
        ],
      },
    },
  ]);
  const projectAnalyticsPromise = Project.aggregate([
    { $match: { owner } },
    {
      $lookup: {
        from: Task.collection.name,
        let: { projectId: "$_id" },
        pipeline: [
          {
            $match: {
              $expr: {
                $and: [
                  { $eq: ["$project", "$$projectId"] },
                  { $eq: ["$owner", owner] },
                ],
              },
            },
          },
          {
            $group: {
              _id: null,
              totalTasks: { $sum: 1 },
              completedTasks: { $sum: { $cond: [{ $eq: ["$status", "done"] }, 1, 0] } },
            },
          },
        ],
        as: "taskSummary",
      },
    },
    {
      $addFields: {
        totalTasks: { $ifNull: [{ $arrayElemAt: ["$taskSummary.totalTasks", 0] }, 0] },
        completedTasks: { $ifNull: [{ $arrayElemAt: ["$taskSummary.completedTasks", 0] }, 0] },
      },
    },
    {
      $addFields: {
        completionPercentage: {
          $cond: [
            { $gt: ["$totalTasks", 0] },
            { $round: [{ $multiply: [{ $divide: ["$completedTasks", "$totalTasks"] }, 100] }, 0] },
            0,
          ],
        },
      },
    },
    {
      $project: {
        name: 1,
        status: 1,
        dueDate: 1,
        totalTasks: 1,
        completedTasks: 1,
        completionPercentage: 1,
      },
    },
    { $sort: { updatedAt: -1 } },
  ]);
  const deadlinePromise = Task.find({
    owner,
    status: { $ne: "done" },
    dueDate: { $gte: now },
  })
    .sort({ dueDate: 1 })
    .limit(8)
    .select("title status priority dueDate project");
  const recentTaskPromise = Task.find({
    owner,
    updatedAt: { $gte: startDate, $lte: now },
  })
    .sort({ updatedAt: -1 })
    .limit(8)
    .select("title status project createdAt updatedAt");
  const recentProjectPromise = Project.find({
    owner,
    updatedAt: { $gte: startDate, $lte: now },
  })
    .sort({ updatedAt: -1 })
    .limit(8)
    .select("name status createdAt updatedAt");

  const [taskResult, projectProgress, upcomingDeadlines, recentTasks, recentProjects] = await Promise.all([
    taskAnalyticsPromise,
    projectAnalyticsPromise,
    deadlinePromise,
    recentTaskPromise,
    recentProjectPromise,
  ]);
  const analytics = taskResult[0] || {};
  const totals = analytics.summary?.[0] || {
    totalTasks: 0,
    completedTasks: 0,
    pendingTasks: 0,
    overdueTasks: 0,
  };
  const totalProjects = projectProgress.length;

  return res.status(200).json({
    status: "success",
    data: {
      range: req.analyticsRange,
      generatedAt: now,
      metrics: {
        totalProjects,
        totalTasks: totals.totalTasks,
        completedTasks: totals.completedTasks,
        pendingTasks: totals.pendingTasks,
        overdueTasks: totals.overdueTasks,
        completionPercentage: totals.totalTasks
          ? Math.round((totals.completedTasks / totals.totalTasks) * 100)
          : 0,
      },
      statusDistribution: analytics.statuses || [],
      priorityDistribution: analytics.priorities || [],
      weeklyProductivity: (analytics.weeklyProductivity || []).map(({ _id, ...item }) => ({
        period: _id,
        ...item,
      })),
      monthlyProductivity: (analytics.monthlyProductivity || []).map(({ _id, ...item }) => ({
        period: _id,
        ...item,
      })),
      projectProgress,
      upcomingDeadlines,
      recentActivity: recentActivity(recentTasks, recentProjects),
    },
  });
}
