const express = require("express");
const prisma = require("../db");
const { requireAuth } = require("../middleware/auth");
const { getProjectAccess, requireProjectAccess, requireProjectManager } = require("../middleware/projectAccess");
const { asyncHandler, ApiError } = require("../utils/errors");
const { taskCreateSchema, taskUpdateSchema } = require("../validators");

const router = express.Router();

router.use(requireAuth);

const taskInclude = {
  project: { select: { id: true, name: true } },
  assignee: { select: { id: true, name: true, email: true } },
  creator: { select: { id: true, name: true, email: true } }
};

function elapsedSeconds(start, end = new Date()) {
  return Math.max(0, Math.floor((end.getTime() - new Date(start).getTime()) / 1000));
}

async function assertAssigneeIsMember(projectId, assigneeId) {
  if (!assigneeId) {
    return;
  }

  const membership = await prisma.teamMember.findUnique({
    where: { userId_projectId: { userId: assigneeId, projectId } }
  });
  const project = await prisma.project.findUnique({ where: { id: projectId }, select: { ownerId: true } });
  if (!membership && project?.ownerId !== assigneeId) {
    throw new ApiError(400, "Assignee must be a project member");
  }
}

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const projectId = req.query.projectId;
    const status = req.query.status;

    const where = {};
    if (projectId) {
      const access = await getProjectAccess(req.user.id, projectId);
      if (req.user.role !== "ADMIN" && !access.role) {
        throw new ApiError(403, "You are not a member of this project");
      }
      where.projectId = projectId;
    } else if (req.user.role !== "ADMIN") {
      where.project = {
        OR: [{ ownerId: req.user.id }, { members: { some: { userId: req.user.id } } }]
      };
    }

    if (status) {
      where.status = status;
    }

    const tasks = await prisma.task.findMany({
      where,
      include: taskInclude,
      orderBy: [{ dueDate: "asc" }, { createdAt: "desc" }]
    });
    res.json({ tasks });
  })
);

router.post(
  "/",
  asyncHandler(async (req, res, next) => {
    const data = taskCreateSchema.parse(req.body);
    req.body.projectId = data.projectId;
    return requireProjectAccess(req, res, async (error) => {
      if (error) return next(error);
      return requireProjectManager(req, res, async (managerError) => {
        if (managerError) return next(managerError);
        try {
          await assertAssigneeIsMember(data.projectId, data.assigneeId);
          const task = await prisma.task.create({
            data: {
              ...data,
              creatorId: req.user.id
            },
            include: taskInclude
          });
          res.status(201).json({ task });
        } catch (creationError) {
          next(creationError);
        }
      });
    });
  })
);

router.patch(
  "/:id",
  asyncHandler(async (req, res, next) => {
    const existing = await prisma.task.findUnique({ where: { id: req.params.id } });
    if (!existing) {
      throw new ApiError(404, "Task not found");
    }

    req.body.projectId = existing.projectId;
    return requireProjectAccess(req, res, async (error) => {
      if (error) return next(error);
      const canEdit =
        req.user.role === "ADMIN" ||
        req.projectAccess.role === "ADMIN" ||
        req.projectAccess.role === "MANAGER" ||
        existing.assigneeId === req.user.id;

      if (!canEdit) {
        return next(new ApiError(403, "You can update only assigned tasks"));
      }

      try {
        const data = taskUpdateSchema.parse(req.body);
        await assertAssigneeIsMember(existing.projectId, data.assigneeId);
        if (data.status === "DONE" && existing.status !== "DONE") {
          const now = new Date();
          const activeSeconds = existing.timerStartedAt ? elapsedSeconds(existing.timerStartedAt, now) : 0;
          data.timerStartedAt = null;
          data.timeSpentSeconds = existing.timeSpentSeconds + activeSeconds;
          data.completedAt = now;
          data.completionSeconds = existing.timeSpentSeconds + activeSeconds;
        } else if (data.status && data.status !== "DONE" && existing.status === "DONE") {
          data.completedAt = null;
          data.completionSeconds = null;
        }
        const task = await prisma.task.update({
          where: { id: req.params.id },
          data,
          include: taskInclude
        });
        res.json({ task });
      } catch (updateError) {
        next(updateError);
      }
    });
  })
);

router.post(
  "/:id/timer/start",
  asyncHandler(async (req, res, next) => {
    const existing = await prisma.task.findUnique({ where: { id: req.params.id } });
    if (!existing) {
      throw new ApiError(404, "Task not found");
    }

    req.body.projectId = existing.projectId;
    return requireProjectAccess(req, res, async (error) => {
      if (error) return next(error);
      const canTrack =
        req.user.role === "ADMIN" ||
        req.projectAccess.role === "ADMIN" ||
        req.projectAccess.role === "MANAGER" ||
        existing.assigneeId === req.user.id ||
        existing.creatorId === req.user.id;

      if (!canTrack) {
        return next(new ApiError(403, "You can track only tasks you manage or own"));
      }

      if (existing.status === "DONE") {
        return next(new ApiError(400, "Completed tasks cannot be restarted"));
      }

      const task = await prisma.task.update({
        where: { id: req.params.id },
        data: {
          timerStartedAt: existing.timerStartedAt || new Date(),
          status: existing.status === "TODO" ? "IN_PROGRESS" : existing.status
        },
        include: taskInclude
      });
      res.json({ task });
    });
  })
);

router.post(
  "/:id/timer/stop",
  asyncHandler(async (req, res, next) => {
    const existing = await prisma.task.findUnique({ where: { id: req.params.id } });
    if (!existing) {
      throw new ApiError(404, "Task not found");
    }

    req.body.projectId = existing.projectId;
    return requireProjectAccess(req, res, async (error) => {
      if (error) return next(error);
      const canTrack =
        req.user.role === "ADMIN" ||
        req.projectAccess.role === "ADMIN" ||
        req.projectAccess.role === "MANAGER" ||
        existing.assigneeId === req.user.id ||
        existing.creatorId === req.user.id;

      if (!canTrack) {
        return next(new ApiError(403, "You can track only tasks you manage or own"));
      }

      if (!existing.timerStartedAt) {
        return next(new ApiError(400, "Task timer is not running"));
      }

      const task = await prisma.task.update({
        where: { id: req.params.id },
        data: {
          timerStartedAt: null,
          timeSpentSeconds: existing.timeSpentSeconds + elapsedSeconds(existing.timerStartedAt)
        },
        include: taskInclude
      });
      res.json({ task });
    });
  })
);

router.delete(
  "/:id",
  asyncHandler(async (req, res, next) => {
    const existing = await prisma.task.findUnique({ where: { id: req.params.id } });
    if (!existing) {
      throw new ApiError(404, "Task not found");
    }

    req.body.projectId = existing.projectId;
    return requireProjectAccess(req, res, (error) => {
      if (error) return next(error);
      return requireProjectManager(req, res, async (managerError) => {
        if (managerError) return next(managerError);
        await prisma.task.delete({ where: { id: req.params.id } });
        res.status(204).send();
      });
    });
  })
);

module.exports = router;
