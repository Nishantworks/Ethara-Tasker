const express = require("express");
const prisma = require("../db");
const { requireAuth } = require("../middleware/auth");
const { requireProjectAccess, requireProjectManager } = require("../middleware/projectAccess");
const { asyncHandler, ApiError } = require("../utils/errors");
const { memberSchema, projectCreateSchema, projectUpdateSchema } = require("../validators");

const router = express.Router();

router.use(requireAuth);

const projectInclude = {
  owner: { select: { id: true, name: true, email: true, role: true } },
  members: {
    include: {
      user: { select: { id: true, name: true, email: true, role: true } }
    },
    orderBy: { joinedAt: "asc" }
  },
  _count: { select: { tasks: true } }
};

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const where =
      req.user.role === "ADMIN"
        ? {}
        : {
            OR: [{ ownerId: req.user.id }, { members: { some: { userId: req.user.id } } }]
          };

    const projects = await prisma.project.findMany({
      where,
      include: projectInclude,
      orderBy: { updatedAt: "desc" }
    });
    res.json({ projects });
  })
);

router.post(
  "/",
  asyncHandler(async (req, res) => {
    const data = projectCreateSchema.parse(req.body);
    const project = await prisma.project.create({
      data: {
        ...data,
        ownerId: req.user.id,
        members: {
          create: {
            userId: req.user.id,
            role: req.user.role === "ADMIN" ? "ADMIN" : "MANAGER"
          }
        }
      },
      include: projectInclude
    });
    res.status(201).json({ project });
  })
);

router.get(
  "/:id",
  requireProjectAccess,
  asyncHandler(async (req, res) => {
    const project = await prisma.project.findUnique({
      where: { id: req.params.id },
      include: projectInclude
    });
    res.json({ project });
  })
);

router.patch(
  "/:id",
  requireProjectAccess,
  requireProjectManager,
  asyncHandler(async (req, res) => {
    const data = projectUpdateSchema.parse(req.body);
    const project = await prisma.project.update({
      where: { id: req.params.id },
      data,
      include: projectInclude
    });
    res.json({ project });
  })
);

router.delete(
  "/:id",
  requireProjectAccess,
  requireProjectManager,
  asyncHandler(async (req, res) => {
    await prisma.project.delete({ where: { id: req.params.id } });
    res.status(204).send();
  })
);

router.post(
  "/:id/members",
  requireProjectAccess,
  requireProjectManager,
  asyncHandler(async (req, res) => {
    const data = memberSchema.parse(req.body);
    const user = await prisma.user.findUnique({ where: { email: data.email } });
    if (!user) {
      throw new ApiError(404, "User not found. Ask them to sign up first.");
    }

    const member = await prisma.teamMember.upsert({
      where: { userId_projectId: { userId: user.id, projectId: req.params.id } },
      update: { role: data.role },
      create: { userId: user.id, projectId: req.params.id, role: data.role },
      include: { user: { select: { id: true, name: true, email: true, role: true } } }
    });
    res.status(201).json({ member });
  })
);

router.delete(
  "/:id/members/:userId",
  requireProjectAccess,
  requireProjectManager,
  asyncHandler(async (req, res) => {
    if (req.params.userId === req.projectAccess.project.ownerId) {
      throw new ApiError(400, "Project owner cannot be removed");
    }
    await prisma.teamMember.delete({
      where: { userId_projectId: { userId: req.params.userId, projectId: req.params.id } }
    });
    res.status(204).send();
  })
);

module.exports = router;
