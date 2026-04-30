const express = require("express");
const prisma = require("../db");
const { requireAuth } = require("../middleware/auth");
const { asyncHandler } = require("../utils/errors");

const router = express.Router();

router.use(requireAuth);

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const projectScope =
      req.user.role === "ADMIN"
        ? {}
        : {
            OR: [{ ownerId: req.user.id }, { members: { some: { userId: req.user.id } } }]
          };

    const taskScope =
      req.user.role === "ADMIN"
        ? {}
        : {
            project: projectScope
          };

    const now = new Date();
    const [projects, totalTasks, overdueTasks, statusGroups, priorityGroups, upcomingTasks, taskTime, completedTime] =
      await Promise.all([
        prisma.project.count({ where: projectScope }),
        prisma.task.count({ where: taskScope }),
        prisma.task.count({
          where: {
            ...taskScope,
            dueDate: { lt: now },
            status: { not: "DONE" }
          }
        }),
        prisma.task.groupBy({
          by: ["status"],
          where: taskScope,
          _count: { status: true }
        }),
        prisma.task.groupBy({
          by: ["priority"],
          where: taskScope,
          _count: { priority: true }
        }),
        prisma.task.findMany({
          where: {
            ...taskScope,
            status: { not: "DONE" }
          },
          include: {
            project: { select: { id: true, name: true } },
            assignee: { select: { id: true, name: true, email: true } }
          },
          orderBy: [{ dueDate: "asc" }, { priority: "desc" }],
          take: 8
        }),
        prisma.task.aggregate({
          where: taskScope,
          _sum: { timeSpentSeconds: true }
        }),
        prisma.task.aggregate({
          where: { ...taskScope, completionSeconds: { not: null } },
          _avg: { completionSeconds: true },
          _count: { completionSeconds: true }
        })
      ]);

    res.json({
      summary: {
        projects,
        totalTasks,
        overdueTasks,
        assignedToMe: await prisma.task.count({
          where: { ...taskScope, assigneeId: req.user.id, status: { not: "DONE" } }
        }),
        trackedSeconds: taskTime._sum.timeSpentSeconds || 0,
        averageCompletionSeconds: Math.round(completedTime._avg.completionSeconds || 0),
        completedTimedTasks: completedTime._count.completionSeconds || 0
      },
      byStatus: Object.fromEntries(statusGroups.map((item) => [item.status, item._count.status])),
      byPriority: Object.fromEntries(priorityGroups.map((item) => [item.priority, item._count.priority])),
      upcomingTasks
    });
  })
);

module.exports = router;
