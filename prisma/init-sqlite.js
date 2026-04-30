require("dotenv").config();

const { PrismaClient } = require("@prisma/client");

const prisma = new PrismaClient();

const statements = [
  `PRAGMA foreign_keys = ON`,
  `CREATE TABLE IF NOT EXISTS User (
    id TEXT NOT NULL PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    passwordHash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'MEMBER',
    createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS Project (
    id TEXT NOT NULL PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT,
    status TEXT NOT NULL DEFAULT 'ACTIVE',
    ownerId TEXT NOT NULL,
    createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT Project_ownerId_fkey FOREIGN KEY (ownerId) REFERENCES User (id) ON DELETE CASCADE ON UPDATE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS TeamMember (
    id TEXT NOT NULL PRIMARY KEY,
    userId TEXT NOT NULL,
    projectId TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'MEMBER',
    joinedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT TeamMember_userId_fkey FOREIGN KEY (userId) REFERENCES User (id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT TeamMember_projectId_fkey FOREIGN KEY (projectId) REFERENCES Project (id) ON DELETE CASCADE ON UPDATE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS Task (
    id TEXT NOT NULL PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT,
    status TEXT NOT NULL DEFAULT 'TODO',
    priority TEXT NOT NULL DEFAULT 'MEDIUM',
    dueDate DATETIME,
    projectId TEXT NOT NULL,
    assigneeId TEXT,
    creatorId TEXT NOT NULL,
    timerStartedAt DATETIME,
    timeSpentSeconds INTEGER NOT NULL DEFAULT 0,
    completedAt DATETIME,
    completionSeconds INTEGER,
    createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT Task_projectId_fkey FOREIGN KEY (projectId) REFERENCES Project (id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT Task_assigneeId_fkey FOREIGN KEY (assigneeId) REFERENCES User (id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT Task_creatorId_fkey FOREIGN KEY (creatorId) REFERENCES User (id) ON DELETE CASCADE ON UPDATE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS WorkSession (
    id TEXT NOT NULL PRIMARY KEY,
    userId TEXT NOT NULL,
    punchedInAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    punchedOutAt DATETIME,
    durationSeconds INTEGER,
    CONSTRAINT WorkSession_userId_fkey FOREIGN KEY (userId) REFERENCES User (id) ON DELETE CASCADE ON UPDATE CASCADE
  )`,
  `ALTER TABLE Task ADD COLUMN timerStartedAt DATETIME`,
  `ALTER TABLE Task ADD COLUMN timeSpentSeconds INTEGER NOT NULL DEFAULT 0`,
  `ALTER TABLE Task ADD COLUMN completedAt DATETIME`,
  `ALTER TABLE Task ADD COLUMN completionSeconds INTEGER`,
  `CREATE UNIQUE INDEX IF NOT EXISTS TeamMember_userId_projectId_key ON TeamMember (userId, projectId)`,
  `CREATE INDEX IF NOT EXISTS Project_ownerId_idx ON Project (ownerId)`,
  `CREATE INDEX IF NOT EXISTS TeamMember_projectId_idx ON TeamMember (projectId)`,
  `CREATE INDEX IF NOT EXISTS Task_projectId_idx ON Task (projectId)`,
  `CREATE INDEX IF NOT EXISTS Task_assigneeId_idx ON Task (assigneeId)`,
  `CREATE INDEX IF NOT EXISTS Task_status_idx ON Task (status)`,
  `CREATE INDEX IF NOT EXISTS WorkSession_userId_idx ON WorkSession (userId)`,
  `CREATE INDEX IF NOT EXISTS WorkSession_punchedOutAt_idx ON WorkSession (punchedOutAt)`
];

async function main() {
  for (const statement of statements) {
    try {
      await prisma.$executeRawUnsafe(statement);
    } catch (error) {
      if (!String(error.message).includes("duplicate column name")) {
        throw error;
      }
    }
  }
  console.log("SQLite database is ready");
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
