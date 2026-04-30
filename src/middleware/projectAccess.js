const prisma = require("../db");
const { ApiError } = require("../utils/errors");

async function getProjectAccess(userId, projectId) {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: {
      id: true,
      ownerId: true,
      members: {
        where: { userId },
        select: { role: true }
      }
    }
  });

  if (!project) {
    throw new ApiError(404, "Project not found");
  }

  const member = project.members[0];
  return {
    project,
    role: project.ownerId === userId ? "ADMIN" : member?.role || null
  };
}

async function requireProjectAccess(req, res, next) {
  try {
    const projectId = req.params.projectId || req.body.projectId || req.params.id;
    const access = await getProjectAccess(req.user.id, projectId);
    if (req.user.role !== "ADMIN" && !access.role) {
      throw new ApiError(403, "You are not a member of this project");
    }
    req.projectAccess = access;
    next();
  } catch (error) {
    next(error);
  }
}

function requireProjectManager(req, res, next) {
  const role = req.projectAccess?.role;
  if (req.user.role === "ADMIN" || role === "ADMIN" || role === "MANAGER") {
    return next();
  }
  return next(new ApiError(403, "Project manager access required"));
}

module.exports = {
  getProjectAccess,
  requireProjectAccess,
  requireProjectManager
};
