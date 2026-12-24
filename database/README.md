# Local MySQL Database Setup

Execute the SQL scripts in order against your local MySQL 8.0+ server using **MySQL Workbench** or the `mysql` CLI:

```powershell
mysql -u root -p < database/01_create_databases.sql
mysql -u root -p < database/02_taskflow_auth_schema.sql
mysql -u root -p < database/03_taskflow_projects_schema.sql
mysql -u root -p < database/04_taskflow_tasks_schema.sql
```

This creates three completely isolated databases:
- `taskflow_auth` (owned by Auth Service, port `8081`)
- `taskflow_projects` (owned by Project Service, port `8082`)
- `taskflow_tasks` (owned by Task Service, port `8083`)

Every microservice uses `spring.jpa.hibernate.ddl-auto=validate` by default in production style — Hibernate validates the entities against these exact schemas without silently mutating tables.
