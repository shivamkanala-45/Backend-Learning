# 🏗️ Production Backend Architecture Guide

Welcome to **Folder 03: Production Backend Architecture Project**! 

In this project, you move away from single-file monolithic Express scripts (`01_basics`, `02_PG_with_Express`) and adopt the **Industry Standard Layered / MVC Architecture** used in professional software companies.

---

## 🏛️ Layered Backend Architecture Blueprint

```text
       ┌─────────────────────────────────────────┐
       │             HTTP Request                │
       └────────────────────┬────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────┐
│ 1. ROUTER LAYER (routes/)                               │
│ Defines API paths, verbs (GET, POST, PATCH, DELETE),    │
│ and attaches middleware hooks.                          │
└───────────────────────────┬─────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────┐
│ 2. MIDDLEWARE LAYER (middlewares/)                      │
│ Request logger, input validator, custom error handler.  │
└───────────────────────────┬─────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────┐
│ 3. CONTROLLER LAYER (controllers/)                      │
│ Parses req.body, req.params, req.query. Calls Service.  │
│ Wraps response in standard ApiResponse wrapper.          │
└───────────────────────────┬─────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────┐
│ 4. SERVICE LAYER (services/)                            │
│ Houses Business Logic: calculations, filtering,         │
│ pagination offset, data validation, domain rules.       │
└───────────────────────────┬─────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────┐
│ 5. DATA ACCESS / MODEL LAYER (models/)                  │
│ Direct SQL Queries ($1, $2 parameterized protection).   │
└───────────────────────────┬─────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────┐
│ 6. DATABASE LAYER (config/db.js)                        │
│ PostgreSQL Connection Pool (pg.Pool).                  │
└─────────────────────────────────────────────────────────┘
```

---

## 📁 File Structure & Responsibilities

| Directory / File | Layer Purpose |
| :--- | :--- |
| **`config/db.js`** | Manages PostgreSQL connection pooling (`pg.Pool`), event listeners, and startup health checks. |
| **`constants/statusCodes.js`** | Clean HTTP Status Code mapping constants (`OK: 200`, `CREATED: 201`, `BAD_REQUEST: 400`, `NOT_FOUND: 404`). |
| **`utils/ApiError.js`** | Custom operational error class extending JavaScript `Error` with HTTP status codes and validation details. |
| **`utils/ApiResponse.js`** | Uniform JSON envelope format `{ success, statusCode, message, data, meta }`. |
| **`utils/asyncHandler.js`** | Higher-order wrapper to remove repetitive `try/catch` blocks in controllers. |
| **`middlewares/`** | `loggerMiddleware.js` (tracks request execution time ms), `validateMiddleware.js` (validates inputs), `errorMiddleware.js` (centralized error catch). |
| **`models/taskModel.js`** | SQL query execution layer. Completely safe from SQL Injection via `$1, $2` parameters. |
| **`services/taskService.js`** | Business rules, query string transformations, pagination offset calculation. |
| **`controllers/taskController.js`** | Request handling, HTTP response code mapping. |
| **`routes/taskRoutes.js`** | Endpoint routing definitions (`/api/v1/tasks`). |
| **`public/`** | Sleek glassmorphism test dashboard to visually interact with all endpoints. |
| **`scripts/init_db.js`** | Auto-creates `tasks` table and seeds default test data. |
| **`server.js`** | Application bootstrap, static server, route binding, graceful process exit (`SIGINT`, `SIGTERM`). |

---

## 🛠️ How to Run

1. **Initialize Table & Seed Sample Data**:
   ```bash
   npm run init-db
   ```

2. **Start Backend Server**:
   ```bash
   npm run step16
   ```
   or
   ```bash
   node 03_backend_architecture_project/server.js
   ```

3. **Open Visual Test Dashboard**:
   Open browser at: `http://localhost:3000`

---

## 🧪 REST API Endpoints Overview

- `GET /api/v1/tasks` - List tasks (Supports: `?search=key`, `?priority=HIGH`, `?status=PENDING`, `?page=1&limit=10`)
- `GET /api/v1/tasks/:id` - Fetch single task by ID
- `POST /api/v1/tasks` - Create task
- `PUT /api/v1/tasks/:id` - Full task update
- `PATCH /api/v1/tasks/:id/status` - Partial status update
- `DELETE /api/v1/tasks/:id` - Delete task
- `GET /api/v1/stats` - Summary stats breakdown
