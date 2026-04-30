const express = require("express");
const prisma = require("../db");
const { requireAuth } = require("../middleware/auth");
const { asyncHandler, ApiError } = require("../utils/errors");

const router = express.Router();

router.use(requireAuth);

function elapsedSeconds(start, end = new Date()) {
  return Math.max(0, Math.floor((end.getTime() - new Date(start).getTime()) / 1000));
}

router.get(
  "/status",
  asyncHandler(async (req, res) => {
    const activeSession = await prisma.workSession.findFirst({
      where: { userId: req.user.id, punchedOutAt: null },
      orderBy: { punchedInAt: "desc" }
    });

    const totalToday = await prisma.workSession.aggregate({
      where: {
        userId: req.user.id,
        punchedOutAt: { not: null },
        punchedInAt: {
          gte: new Date(new Date().setHours(0, 0, 0, 0))
        }
      },
      _sum: { durationSeconds: true }
    });

    res.json({
      activeSession,
      activeElapsedSeconds: activeSession ? elapsedSeconds(activeSession.punchedInAt) : 0,
      todaySeconds: totalToday._sum.durationSeconds || 0
    });
  })
);

router.post(
  "/punch-in",
  asyncHandler(async (req, res) => {
    const existing = await prisma.workSession.findFirst({
      where: { userId: req.user.id, punchedOutAt: null }
    });

    if (existing) {
      return res.json({ session: existing, message: "Already punched in" });
    }

    const session = await prisma.workSession.create({
      data: { userId: req.user.id }
    });
    res.status(201).json({ session });
  })
);

router.post(
  "/punch-out",
  asyncHandler(async (req, res) => {
    const session = await prisma.workSession.findFirst({
      where: { userId: req.user.id, punchedOutAt: null },
      orderBy: { punchedInAt: "desc" }
    });

    if (!session) {
      throw new ApiError(400, "Punch in before punching out");
    }

    const punchedOutAt = new Date();
    const updated = await prisma.workSession.update({
      where: { id: session.id },
      data: {
        punchedOutAt,
        durationSeconds: elapsedSeconds(session.punchedInAt, punchedOutAt)
      }
    });

    res.json({ session: updated });
  })
);

module.exports = router;
