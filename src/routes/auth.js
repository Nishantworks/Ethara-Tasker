const bcrypt = require("bcryptjs");
const express = require("express");
const prisma = require("../db");
const { requireAuth, signToken } = require("../middleware/auth");
const { asyncHandler, ApiError } = require("../utils/errors");
const { loginSchema, signupSchema } = require("../validators");

const router = express.Router();

function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt
  };
}

router.post(
  "/signup",
  asyncHandler(async (req, res) => {
    const data = signupSchema.parse(req.body);
    const existing = await prisma.user.findUnique({ where: { email: data.email } });
    if (existing) {
      throw new ApiError(409, "Email is already registered");
    }

    const usersCount = await prisma.user.count();
    const passwordHash = await bcrypt.hash(data.password, 12);
    const user = await prisma.user.create({
      data: {
        name: data.name,
        email: data.email,
        passwordHash,
        role: usersCount === 0 ? "ADMIN" : "MEMBER"
      }
    });

    res.status(201).json({ token: signToken(user), user: publicUser(user) });
  })
);

router.post(
  "/login",
  asyncHandler(async (req, res) => {
    const data = loginSchema.parse(req.body);
    const user = await prisma.user.findUnique({ where: { email: data.email } });
    if (!user || !(await bcrypt.compare(data.password, user.passwordHash))) {
      throw new ApiError(401, "Invalid email or password");
    }

    res.json({ token: signToken(user), user: publicUser(user) });
  })
);

router.get("/me", requireAuth, (req, res) => {
  res.json({ user: req.user });
});

module.exports = router;
