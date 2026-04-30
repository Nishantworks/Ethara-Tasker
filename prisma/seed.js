const bcrypt = require("bcryptjs");
const { PrismaClient } = require("@prisma/client");

const prisma = new PrismaClient();

async function main() {
  const passwordHash = await bcrypt.hash("Password123!", 12);

  const admin = await prisma.user.upsert({
    where: { email: "admin@example.com" },
    update: {},
    create: {
      name: "Admin User",
      email: "admin@example.com",
      passwordHash,
      role: "ADMIN"
    }
  });

  const manager = await prisma.user.upsert({
    where: { email: "manager@example.com" },
    update: {},
    create: {
      name: "Project Manager",
      email: "manager@example.com",
      passwordHash,
      role: "MANAGER"
    }
  });

  const project = await prisma.project.upsert({
    where: { id: "demo-project" },
    update: {},
    create: {
      id: "demo-project",
      name: "Launch Workspace",
      description: "Demo project with team and task data.",
      ownerId: admin.id,
      members: {
        create: [
          { userId: admin.id, role: "ADMIN" },
          { userId: manager.id, role: "MANAGER" }
        ]
      },
      tasks: {
        create: [
          {
            title: "Finalize onboarding flow",
            status: "IN_PROGRESS",
            priority: "HIGH",
            creatorId: admin.id,
            assigneeId: manager.id,
            dueDate: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000)
          },
          {
            title: "Review overdue report",
            status: "TODO",
            priority: "URGENT",
            creatorId: admin.id,
            assigneeId: admin.id,
            dueDate: new Date(Date.now() - 24 * 60 * 60 * 1000)
          }
        ]
      }
    }
  });

  console.log(`Seeded ${admin.email}, ${manager.email}, and ${project.name}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
