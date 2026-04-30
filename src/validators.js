const { z } = require("zod");

const id = z.string().min(1);
const email = z.string().trim().toLowerCase().email();
const password = z.string().min(8, "Password must be at least 8 characters");
const role = z.enum(["ADMIN", "MANAGER", "MEMBER"]);
const projectStatus = z.enum(["PLANNING", "ACTIVE", "COMPLETED", "ARCHIVED"]);
const taskStatus = z.enum(["TODO", "IN_PROGRESS", "REVIEW", "DONE"]);
const taskPriority = z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]);
const dueDate = z
  .string()
  .datetime()
  .optional()
  .nullable()
  .transform((value) => (value ? new Date(value) : null));

const signupSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email,
  password
});

const loginSchema = z.object({
  email,
  password: z.string().min(1)
});

const projectCreateSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(1000).optional().nullable(),
  status: projectStatus.optional()
});

const projectUpdateSchema = projectCreateSchema.partial();

const memberSchema = z.object({
  email,
  role: role.default("MEMBER")
});

const taskCreateSchema = z.object({
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().max(2000).optional().nullable(),
  status: taskStatus.optional(),
  priority: taskPriority.optional(),
  dueDate,
  assigneeId: id.optional().nullable(),
  projectId: id
});

const taskUpdateSchema = taskCreateSchema
  .omit({ projectId: true })
  .partial();

module.exports = {
  loginSchema,
  memberSchema,
  projectCreateSchema,
  projectUpdateSchema,
  signupSchema,
  taskCreateSchema,
  taskUpdateSchema
};
