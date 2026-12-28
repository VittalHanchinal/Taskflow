# TaskFlow — Metadata-Driven Access Control (Plain-English Guide)

## 1. The Big Idea
Right now, TaskFlow checks roles inside code (like `if role == "ADMIN"`). To change who can do what, a developer has to edit Java and React code, rebuild, and restart the servers.

With **Metadata-Driven Access Control**, we move those rules into **MySQL database tables**.
Admin ticks or unticks a checkbox on screen -> Java saves it to MySQL -> the whole app updates automatically, with **no code edit and no restart**.

---

## 2. Block Diagram

```mermaid
flowchart TB
    subgraph FE["Layer 1 — Frontend (React :5173)"]
        ADMIN["Admin Screen\n/admin/access-control"]
        USER["User Screens\nSidebar + Protected + Can"]
    end

    GW["Layer 2 — API Gateway (:8080)\nChecks JWT • Blocks /internal/**"]

    subgraph BE["Layer 3 — Backend Microservices"]
        AUTH["Auth Service (:8081)\nTHE BRAIN\nSaves & serves metadata"]
        SVC["Project (:8082) & Task (:8083)\nTHE ENFORCERS\n@perm.has('...') → 200 / 403"]
    end

    DB[("Layer 4 — MySQL taskflow_auth\nroles • permissions • role_permissions\nuser_permission_overrides • feature_flags")]

    ADMIN -->|"1. Save checkboxes (PUT)"| GW
    USER <-->|"4. Load rules (JSON) / API calls"| GW
    GW --> AUTH
    GW --> SVC
    SVC <-->|"5. OpenFeign + Secret Key (60s cache)"| AUTH
    AUTH <-->|"2. Read / Save SQL"| DB
```

### Permission Check Block Diagram (Decision Order)

```mermaid
flowchart LR
    REQ["User Clicks Action"] --> F{"1. feature_flags\nFeature ON?"}
    F -->|"NO (OFF)"| DENY1["STOP — BLOCKED"]
    F -->|"YES (ON)"| O{"2. overrides\nSpecial slip?"}
    O -->|"ALLOW"| ALLOW["200 OK — ALLOWED"]
    O -->|"DENY"| DENY2["403 — BLOCKED"]
    O -->|"None"| R{"3. role_permissions\nBox ticked?"}
    R -->|"YES"| ALLOW
    R -->|"NO"| DENY2
```

---

## 3. How the 4 Layers Work Together

### Layer 1 — Frontend (React, port 5173)
What the user sees in the browser.
* **Admin screen (`/admin/access-control`):** Only for Admin. Has 3 tabs:
  * **Roles:** view or create roles (example: `QA_LEAD`, `TEAM_LEAD`).
  * **Matrix:** checkboxes showing which role gets which permission.
  * **Feature Flags:** ON/OFF switches for whole features.
* **Normal user screens:** After login, React calls `GET /api/v1/auth/me/access` **once** (inside `AuthContext`). Using that list:
  * The **Sidebar** shows only allowed menu items.
  * **Routes** block pages the user should not open.
  * **Buttons** show or hide automatically using `<Can permission="...">`.

> **Important:** React never connects directly to MySQL. It always talks through the API Gateway and Java backend.

### Layer 2 — Middleware (API Gateway, port 8080)
The security guard between React and the backend servers.
* Checks the user's **JWT token**.
* Removes any fake `X-User-*` or `X-Internal-*` headers.
* **Blocks `/internal/**`** so nobody from the internet can call private server-to-server APIs.
* Sends requests to the right server:
  * `/api/v1/auth/**` and `/api/v1/access/**` -> **Auth Service (8081)**
  * `/api/v1/projects/**` and `/api/v1/teams/**` -> **Project Service (8082)**
  * `/api/v1/tasks/**`, `/api/v1/workload/**`, `/api/v1/dashboard/**` -> **Task Service (8083)**

### Layer 3 — Backend (Java Spring Boot Services)
* **Auth Service (8081) — The Brain:**
  It is the only service connected to the `taskflow_auth` database.
  * Saves rule changes from Admin and clears cached old rules.
  * Serves `GET /api/v1/auth/me/access` for React.
  * Serves `GET /internal/users/{id}/access` for Project and Task services.
* **Project Service (8082) & Task Service (8083) — The Enforcers:**
  They cannot read `taskflow_auth` directly.
  * Once per request (inside `JwtAuthenticationFilter`), they ask Auth Service using **OpenFeign** with the secret `X-Internal-Service-Key` header.
  * They remember the answer for **60 seconds** (cache) so it stays fast.
  * On every endpoint, a single annotation checks the permission:
    `@PreAuthorize("@perm.has('PROJECT_DELETE')")`
    Allowed -> **200 OK**. Not allowed -> **403 Forbidden**.

### Layer 4 — Database (MySQL, port 3306, `taskflow_auth`)
Stores all rules in **5 new tables**:

1. **`roles`** — All roles (`ADMIN`, `PROJECT_MANAGER`, `EMPLOYEE`, or new ones you create).
2. **`permissions`** — Every action, sidebar menu, and feature code (example: `PROJECT_DELETE`, `TASK_APPROVE`, `MENU_TEAMS`).
3. **`role_permissions`** — The checkbox matrix. Ticking a box adds 1 row; unticking removes 1 row.
4. **`user_permission_overrides`** — Optional special exception for **one single person** (`ALLOW` or `DENY`).
   Example: Ravi is an `EMPLOYEE`, manager is on leave, so Admin gives only Ravi `ALLOW` for `TASK_APPROVE`.
5. **`feature_flags`** — Master ON/OFF switches for the whole app (example: `TEAMS`, `KANBAN_DRAG_DROP`).

*(We also add `users.role_id` pointing to `roles.id`, while keeping `users.role` so no existing data breaks.)*

---

## 4. How Every Permission Check Is Decided (Always in This Order)

1. **Check 1 — `feature_flags`:** Is the feature turned ON for everyone?
   If **OFF**, stop and block everyone (even Admin).
2. **Check 2 — `user_permission_overrides`:** Does this single user have a special `ALLOW` or `DENY`?
   If found, follow it and stop.
3. **Check 3 — `role_permissions`:** Is the checkbox ticked for this user's role?
   If **ticked**, allow (**200 OK**). If **unticked**, block (**403 Forbidden**).

---

## 5. Complete Workflow (Real Example)

Suppose Admin wants to **stop Project Managers from deleting projects**:

1. **Admin** logs in and opens `/admin/access-control`.
2. Admin unticks `PROJECT_DELETE` under `PROJECT_MANAGER` and clicks **Save**.
3. React sends `PUT /api/v1/access/roles/{roleId}/permissions` through the **API Gateway (8080)**.
4. **Auth Service (8081)** confirms Admin has `ACCESS_MANAGE`, deletes that row from `role_permissions` in **MySQL**, and clears the cache.
5. Next time a **Project Manager** refreshes the page, React calls `GET /api/v1/auth/me/access` and hides the **Delete** button.
6. Even if they try calling the Delete API manually in Postman, **Project Service (8082)** checks Auth Service via OpenFeign, sees `PROJECT_DELETE` is missing, and blocks it with **403 Forbidden**.

---

## 6. Who Can Edit the Checkboxes?
* Only users with the **`ACCESS_MANAGE`** permission.
* By default, **only `ADMIN`** gets `ACCESS_MANAGE` (never `PROJECT_MANAGER` or `EMPLOYEE`).
* The `ADMIN` role is marked `is_system = true`, so nobody can accidentally untick `ACCESS_MANAGE` from `ADMIN` and lock everyone out.

---

## 7. Files We Will Create & Update (Build Order)

1. **Database**
   * Create: `database/06_taskflow_access_metadata.sql`
2. **Auth Service (`:8081`)**
   * Create: `AccessController.java`, `AccessMetadataService.java`, entities, repositories, and DTOs for the 5 tables.
   * Update: `AuthController.java` (add `GET /api/v1/auth/me/access`).
   * Update: `InternalUserController.java` (add `GET /internal/users/{id}/access`).
3. **API Gateway (`:8080`)**
   * Update: `api-gateway/src/main/resources/application.properties` (add `/api/v1/access/**` to the Auth route).
4. **Project Service (`:8082`) & Task Service (`:8083`)**
   * Create: `PermissionChecker.java` (`@Component("perm")`).
   * Update: `AuthServiceClient.java`, `JwtAuthenticationFilter.java`, `AuthPrincipal.java`, and controllers (`ProjectController`, `TeamController`, `TaskController`, `AnalyticsController`).
5. **Frontend (`:5173`)**
   * Create: `frontend/src/api/accessApi.js`, `frontend/src/components/Can.jsx`, `frontend/src/pages/AccessControlPage.jsx`.
   * Update: `AuthContext.jsx`, `AppLayout.jsx`, `router.jsx`, and pages that check `role === '...'`.
6. **Verify**
   * Compile all 4 Java services and build React.
   * Test live in the browser by toggling a checkbox as Admin and verifying the change as Manager/Employee.
