# TaskFlow — Full-Stack Microservices Project Management System

TaskFlow is a production-style Project Management System built with **Java 21**, **Spring Boot 3.4**, **Spring Cloud 2024 (Gateway + OpenFeign)**, **Spring Security + JWT**, **MySQL 8**, and **React + TanStack Router + TanStack Query + Axios**.

## Architecture

| Component | Port | Database | Responsibility |
|---|---:|---|---|
| **API Gateway** | `8080` | — | Edge routing, CORS, anti-spoofing header stripping, `/internal/**` blocking, JWT validation |
| **Auth Service** | `8081` | `taskflow_auth` | Registration, login, rotating `HttpOnly` refresh cookies, JWT issuance/revocation, profile, Admin user management |
| **Project Service** | `8082` | `taskflow_projects` | Project CRUD, membership, PM assignment, safe deletion guard, audit logs, cached progress summary |
| **Task Service** | `8083` | `taskflow_tasks` | Core workflow (`TODO -> IN_PROGRESS -> IN_REVIEW -> COMPLETED`), approvals/rejections, comments, activity logs, analytics, overdue scheduler |
| **React Frontend** | `5173` | — | 17-page SaaS UI with role-based navigation, Kanban/table board, TanStack Router & Query, silent token refresh |

### Acyclic Inter-Service Dependency Graph (No Eureka / No Docker)
```text
Task Service (8083) ──OpenFeign──▶ Project Service (8082) ──OpenFeign──▶ Auth Service (8081)
Task Service (8083) ──OpenFeign───────────────────────────────────────▶ Auth Service (8081)
```

---

## Prerequisites (Local — No Docker)

- **JDK 21**
- **Maven 3.9+**
- **Node.js 20 or 22 LTS** & npm
- **MySQL 8.0+ Server** running locally on port `3306`

---

## 1. Database Setup

Run the SQL scripts in order via MySQL Workbench or CLI:

```powershell
mysql -u root -p < database/01_create_databases.sql
mysql -u root -p < database/02_taskflow_auth_schema.sql
mysql -u root -p < database/03_taskflow_projects_schema.sql
mysql -u root -p < database/04_taskflow_tasks_schema.sql
```

This creates three isolated schemas: `taskflow_auth`, `taskflow_projects`, and `taskflow_tasks`. There are **no cross-database foreign keys**.

---

## 2. Environment Variables

Copy the example keys from [`.env.example`](.env.example) into your shell / IDE run configuration (never commit real secrets):

```powershell
# Generate a strong Base64 JWT secret (384 bits)
$bytes = New-Object byte[] 48
[Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
$env:JWT_SECRET = [Convert]::ToBase64String($bytes)

$env:INTERNAL_SERVICE_KEY = "replace-with-random-internal-key"
$env:MYSQL_HOST = "localhost"
$env:MYSQL_PORT = "3306"
$env:MYSQL_USERNAME = "root"
$env:MYSQL_PASSWORD = "your-mysql-password"

# Bootstrap initial Admin (created once if no ADMIN exists yet)
$env:ADMIN_BOOTSTRAP_ENABLED = "true"
$env:ADMIN_EMAIL = "admin@taskflow.local"
$env:ADMIN_PASSWORD = "StrongAdminPassword@123"
```

---

## 3. Start Backend Services

Each microservice is completely standalone. Start each one in its own terminal (recommended order):

```powershell
# Terminal 1: Auth Service (:8081)
cd auth-service; mvn spring-boot:run

# Terminal 2: Project Service (:8082)
cd project-service; mvn spring-boot:run

# Terminal 3: Task Service (:8083)
cd task-service; mvn spring-boot:run

# Terminal 4: API Gateway (:8080)
cd api-gateway; mvn spring-boot:run
```

---

## 4. Start React Frontend

```powershell
cd frontend
Copy-Item .env.example .env.local
npm install
npm run dev
```

Open **http://localhost:5173** and sign in with your bootstrapped Admin credentials or register a new Employee account.

---

## 5. Documentation

- [Architecture & Security Decisions](docs/architecture.md)
- [REST API Reference](docs/api-reference.md)
