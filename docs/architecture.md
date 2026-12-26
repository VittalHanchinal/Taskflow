# TaskFlow — System Architecture (Simple Guide)

> **Tip:** Press **`Ctrl + Shift + V`** in VS Code / Antigravity to view this file in formatted Preview mode.

---

## 1. What Is TaskFlow?

TaskFlow is a **full-stack Project Management System** built with **microservices**.
Instead of putting all backend code inside one giant project, the backend is split into **4 small, independent Spring Boot apps**, plus **1 React frontend**.

---

## 2. All 5 Parts of the Application

| Part | Port | Database Used | What It Does |
|---|---:|---|---|
| **React Frontend** | `5173` | None | The web UI that users see (Login, Dashboards, Projects, Kanban Board, Profile) |
| **API Gateway** | `8080` | None | Single front door for all API calls — checks login tokens and forwards requests |
| **Auth Service** | `8081` | `taskflow_auth` | Register, Login, Logout, Refresh Token, Profile, Password Change, User Management |
| **Project Service** | `8082` | `taskflow_projects` | Create/Edit/Delete Projects, Add/Remove Members, Assign Managers, Audit History |
| **Task Service** | `8083` | `taskflow_tasks` | Tasks, Status Workflow, Approve/Reject, Comments, Activity Log, Overdue Check, Stats |

---

## 3. How Everything Connects

```text
   [ React Frontend :5173 ]
              |
              |  All requests go here (with Bearer JWT token)
              v
    [ API Gateway :8080 ]
       |        |        |
       v        v        v
  [ Auth ]  [ Project ]  [ Task ]
   :8081      :8082       :8083
     |          |           |
     v          v           v
taskflow_   taskflow_   taskflow_
  auth      projects      tasks
```

### How Services Talk to Each Other (OpenFeign)

Services **never** access each other's databases. Instead, they call internal REST APIs:

```text
Task Service  --->  Project Service  --->  Auth Service
Task Service  --------------------------->  Auth Service
```

- **Task Service calls Project Service** to check that a project exists and the assigned employee is a member of that project.
- **Task Service calls Auth Service** to get user names/emails and check if the user account is still active.
- **Project Service calls Auth Service** to verify managers/members exist and are active.
- **No circular dependency:** Project Service does **not** call Task Service. Instead, whenever a task changes, Task Service sends a one-way summary update (`totalTasks`, `activeTasks`, `completedTasks`) to Project Service.

---

## 4. Folder Structure

```text
TASKFLOW/
├── api-gateway/        # Port 8080 (standalone pom.xml)
├── auth-service/       # Port 8081 (standalone pom.xml)
├── project-service/    # Port 8082 (standalone pom.xml)
├── task-service/       # Port 8083 (standalone pom.xml)
├── frontend/           # Port 5173 (React + Vite + TanStack Router & Query + Axios)
├── database/           # SQL files to create the 3 MySQL databases & tables
├── docs/               # architecture.md and api-reference.md
├── .env.example        # Sample environment settings (safe to share)
├── .env                # Your real local secrets (gitignored, never pushed)
└── README.md           # Setup and run instructions
```

Inside each Java service, code is organized into simple layers:

```text
Controller  ->  receives HTTP requests from the frontend/gateway
Service     ->  contains business rules and permission checks
Repository  ->  talks to MySQL using Spring Data JPA
Entity      ->  Java class matching a database table
DTO         ->  data format sent in/out of APIs (hides passwords, etc.)
Config      ->  Security, CORS, OpenFeign setup
Security    ->  JWT verification and internal service-key filter
Exception   ->  Global error handling with consistent JSON responses
```

---

## 5. User Roles and Permissions

| Action | ADMIN | PROJECT_MANAGER | EMPLOYEE |
|---|:---:|:---:|:---:|
| Manage users, change roles, activate/deactivate | Yes | Read-only list | No |
| Create projects | Yes | Yes (assigned to self) | No |
| Update projects / add or remove members | All | Own projects only | No |
| Delete a project (only if 0 active tasks) | Yes | No | No |
| Create, edit, reassign tasks | All | Own projects only | No |
| Move task: `TODO -> IN_PROGRESS -> IN_REVIEW` | Yes | Own projects | Own tasks only |
| Approve / Reject task (`IN_REVIEW -> COMPLETED`) | Yes | Own projects | **No** |
| Comment & view activity history | All | Own projects | Own tasks only |
| View workload | All employees | Team in own projects | Self only |

---

## 6. How Login & Security Work (Step by Step)

1. User logs in with email and password on `http://localhost:5173`.
2. **Auth Service** checks the BCrypt-hashed password and makes sure the account is active.
3. Auth Service returns:
   - **Access Token (JWT, lasts 15 minutes):** saved **only in memory** inside React (not `localStorage`, so XSS scripts cannot steal it easily).
   - **Refresh Token (lasts 7 days):** saved in an **`HttpOnly` cookie** (JavaScript cannot read it) and rotated on every refresh.
4. On every API request:
   - **API Gateway** strips fake `X-User-*` / `X-Internal-*` headers sent by attackers, blocks `/internal/**` URLs, and verifies the JWT.
   - **Each microservice** checks the JWT again and asks Auth Service if the user is still active and their `token_version` matches.
5. **Logout / Password Change / Role Change / Deactivation:**
   - Logout blocks that token ID (`jti`) in `revoked_access_tokens`.
   - Password change, role change, or deactivation increases `users.token_version`, immediately logging out all old tokens.
6. **Public Registration** always creates an `EMPLOYEE` account — even if someone tries to send `"role": "ADMIN"`.

---

## 7. Database Tables (3 Separate MySQL Databases)

### `taskflow_auth` (owned by Auth Service)
- `users` — user profile, role, active flag, password hash, `token_version`
- `refresh_tokens` — hashed refresh tokens with expiry and revoked flag
- `revoked_access_tokens` — logged-out access token IDs (`jti`)

### `taskflow_projects` (owned by Project Service)
- `projects` — code, name, description, dates, status, `manager_id`, task summary counts & completion %
- `project_members` — links users to projects (unique per project + user)
- `project_audit_logs` — records project creation, updates, manager changes, member changes

### `taskflow_tasks` (owned by Task Service)
- `tasks` — task key, project ID, title, description, assignee ID, priority, status, dates, overdue flag, version
- `task_comments` — comments on each task
- `task_activity_logs` — full timeline of changes (status, priority, assignee, deadline, approve/reject)
- `overdue_notifications` — tracks alerted overdue tasks (unique per task + due date, prevents duplicates)

---

## 8. Task Status Workflow

```text
TODO  --->  IN_PROGRESS  --->  IN_REVIEW  --->  COMPLETED   (PM / Admin approves)
                 ^                  |
                 |__________________|
              PM / Admin rejects (reason required)
```

- Employees **cannot** mark a task as `COMPLETED` directly — they submit it for review.
- Overdue tasks are detected automatically by a **Spring Scheduler** (default: every 5 minutes) when `due_date < today` and `status != COMPLETED`.
- Completing or extending a task's due date automatically clears its overdue flag.
- Project completion percentage: `(completedTasks / totalTasks) * 100` (returns `0` if there are no tasks).
