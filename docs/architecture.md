# TaskFlow Architecture & Security Notes

## Service Boundaries
- **Auth Service (`:8081`)** owns `taskflow_auth` (`users`, `refresh_tokens`, `revoked_access_tokens`).
- **Project Service (`:8082`)** owns `taskflow_projects` (`projects`, `project_members`, `project_audit_logs`).
- **Task Service (`:8083`)** owns `taskflow_tasks` (`tasks`, `task_comments`, `task_activity_logs`, `overdue_notifications`).
- **API Gateway (`:8080`)** routes all public `/api/v1/**` traffic, handles CORS for `:5173`, blocks `/internal/**`, strips untrusted client identity headers, and performs edge JWT validation.

## Why No Circular Dependency Exists
`Task Service -> Project Service -> Auth Service`.
To prevent a `Project <-> Task` cycle while keeping `GET /api/v1/projects` fast and enforcing safe project deletion (`409 Conflict` when `active_tasks > 0`), `Task Service` sends one-way summary updates to `Project Service`'s `POST /internal/projects/{id}/task-summary`. `Task Service` remains the authoritative source of truth on `GET /api/v1/tasks/projects/{projectId}/progress`.

## Token Storage & Security Trade-Offs
- **Access Token (15 min)**: Held **only in React memory** (`axiosInstance.js`). Protected against `localStorage` XSS scraping; cleared on reload and silently restored via `/auth/refresh`.
- **Refresh Token (7 days, rotated on every use)**: Stored in an **`HttpOnly`, `SameSite=Lax`, `Path=/api/v1/auth` cookie** (`Secure=true` in HTTPS production via `JWT_COOKIE_SECURE=true`).
- **Trade-off**: Using cookies requires CSRF protection, mitigated with `SameSite=Lax`, strict CORS allow-list (`http://localhost:5173`), `withCredentials: true`, and JSON-only endpoints.
- **Immediate Revocation**: Logout stores the access token `jti` in `revoked_access_tokens` and revokes the refresh token. Password changes, role updates, and account deactivations increment `users.token_version`, invalidating all active JWTs across all services.

## Defense-in-Depth
1. Gateway strips `X-User-Id`, `X-User-Role`, `X-User-Email`, `X-Auth-Verified`, and `X-Internal-Service-Key` from every incoming request.
2. Gateway blocks `/internal/**` with `403 Forbidden`.
3. Every microservice validates the Bearer JWT signature/expiry/issuer and checks live user `active` & `token_version` state against Auth Service.
4. Internal Feign endpoints additionally verify `X-Internal-Service-Key` using constant-time comparison (`MessageDigest.isEqual`).
