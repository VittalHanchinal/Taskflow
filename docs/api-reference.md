# TaskFlow REST API Reference

All client requests go through the API Gateway at `http://localhost:8080/api/v1`.

## Auth Service (`/auth`, `/users`)
- `POST /auth/register` — Public. Always assigns `EMPLOYEE` (ignores any role sent by client).
- `POST /auth/login` — Public. Returns access token + sets `HttpOnly` refresh cookie.
- `POST /auth/refresh` — Uses `HttpOnly` refresh cookie, rotates token, returns new access token.
- `POST /auth/logout` — Authenticated. Revokes current access `jti` + refresh token, clears cookie.
- `GET /auth/me` / `PUT /auth/me` — Get or update own profile.
- `PUT /auth/change-password` — Validates current password, updates hash, bumps `token_version`.
- `GET /users`, `GET /users/{id}` — `ADMIN`, `PROJECT_MANAGER`.
- `POST /users`, `PATCH /users/{id}/status`, `PATCH /users/{id}/role`, `GET /users/stats` — `ADMIN`.

## Project Service (`/projects`)
- `POST /projects` — `ADMIN`, `PROJECT_MANAGER`.
- `GET /projects`, `GET /projects/my`, `GET /projects/{id}` — Role/membership-scoped.
- `PUT /projects/{id}` — Owning `PROJECT_MANAGER` or `ADMIN`.
- `PATCH /projects/{id}/manager` — `ADMIN` only.
- `DELETE /projects/{id}` — `ADMIN` only; returns `409 Conflict` when `active_tasks > 0`.
- `GET /projects/{id}/members`, `POST /projects/{id}/members`, `DELETE /projects/{id}/members/{userId}`.
- `GET /projects/{id}/audit`, `GET /projects/stats`.

## Task Service (`/tasks`, `/workload`, `/dashboard`)
- `POST /tasks` — Owning `PROJECT_MANAGER` or `ADMIN` (validates project & membership via OpenFeign).
- `GET /tasks` — Search, filter (`projectId`, `assigneeId`, `status`, `priority`, `dueFrom`, `dueTo`, `overdueOnly`), paginate & sort.
- `GET /tasks/my`, `GET /tasks/overdue`, `GET /tasks/{id}`.
- `PUT /tasks/{id}`, `PATCH /tasks/{id}/assign`, `DELETE /tasks/{id}` — Owning `PROJECT_MANAGER` or `ADMIN`.
- `PATCH /tasks/{id}/status` — Allowed transitions: `TODO -> IN_PROGRESS -> IN_REVIEW`. Direct `COMPLETED` is rejected.
- `POST /tasks/{id}/approve` — `IN_REVIEW -> COMPLETED` (owning PM / `ADMIN`).
- `POST /tasks/{id}/reject` — `IN_REVIEW -> IN_PROGRESS` with required `reason` (owning PM / `ADMIN`).
- `GET /tasks/{id}/comments`, `POST /tasks/{id}/comments` — Empty comments rejected.
- `GET /tasks/{id}/activity` — Full immutable audit history.
- `GET /tasks/projects/{projectId}/progress` — Live DB progress (safe with 0 tasks).
- `GET /workload`, `GET /workload/me`, `GET /dashboard/stats`.
- `POST /tasks/projects/{projectId}/resync-summary`, `POST /tasks/overdue/run-now` — `ADMIN`.
