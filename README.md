# TeamFlow Project Manager

Full-stack project management app with authentication, project/team management, task assignment, status tracking, dashboard metrics, REST APIs, SQL relationships, validations, and role-based access control.

## Features

- Signup and login with JWT authentication.
- First registered user becomes `ADMIN`; later users default to `MEMBER`.
- Projects have owners, team members, project-level roles, and tasks.
- Tasks support assignment, status, priority, due dates, and overdue tracking.
- Dashboard API summarizes project count, total tasks, overdue tasks, assigned work, and status/priority groups.
- RBAC:
  - `ADMIN` can view and manage all records.
  - Project `ADMIN` / `MANAGER` can manage project members and tasks.
  - Members can view project data and update tasks assigned to them.

## Tech Stack

- Node.js + Express
- SQLite + Prisma
- Zod validations
- JWT + bcrypt
- Static HTML/CSS/JS dashboard
- Railway deployment config

## Local Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create `.env` from `.env.example` and set:

   ```bash
   DATABASE_URL="file:./dev.db"
   JWT_SECRET="a-long-random-secret"
   ```

3. Push the schema and seed demo data:

   ```bash
   npm run db:push
   npm run db:seed
   ```

4. Start the app:

   ```bash
   npm run dev
   ```

5. Open `http://localhost:3000`.

Demo users after seeding:

- `admin@example.com` / `Password123!`
- `manager@example.com` / `Password123!`

## REST API

Auth:

- `POST /api/auth/signup`
- `POST /api/auth/login`
- `GET /api/auth/me`

Projects:

- `GET /api/projects`
- `POST /api/projects`
- `GET /api/projects/:id`
- `PATCH /api/projects/:id`
- `DELETE /api/projects/:id`
- `POST /api/projects/:id/members`
- `DELETE /api/projects/:id/members/:userId`

Tasks:

- `GET /api/tasks`
- `GET /api/tasks?projectId=PROJECT_ID`
- `POST /api/tasks`
- `PATCH /api/tasks/:id`
- `DELETE /api/tasks/:id`

Dashboard:

- `GET /api/dashboard`

## Railway Deployment

1. Push this repository to GitHub.
2. Create a Railway project from the GitHub repo.
3. Add a Railway volume mounted at `/data` if you want database persistence across redeploys.
4. Set service variables:

   ```bash
   DATABASE_URL=file:/data/teamflow.db
   JWT_SECRET=<long-random-secret>
   ```

5. Deploy. `railway.json` runs `npm run db:push && npm start`.
6. Optional seed command from Railway shell:

   ```bash
   npm run db:seed
   ```

The app exposes `/health` for Railway health checks.
