# 🛡️ Step 17-21: The Complete Express Middleware Architecture Guide

Welcome to the **Middleware Architecture** module. Middleware is the core backbone of Express.js, handling everything that happens between an incoming HTTP request and the outgoing HTTP response.

---

## 📂 Step-by-Step Modular Learning Directory: `steps/`

To make learning easy and prevent confusing 800-line monolithic files, this entire topic has been divided into 5 focused lessons from basic to advanced. Each lesson contains **deep line-by-line explanations**, an **interactive visual frontend**, and **interview preparation gold**:

| Level | File | Concept Covered | Run Command | Port |
|---|---|---|---|---|
| **1 (Basic)** | [01_simple_middleware_flow.js](file:///e:/Backend/04_middleware/steps/01_simple_middleware_flow.js) | The Airport Security model, `(req, res, next)`, mutating `req`, the "Forgot next()" bug | `npm run mw:1` | http://localhost:4001 |
| **2 (Medium-Low)** | [02_middleware_types_scopes.js](file:///e:/Backend/04_middleware/steps/02_middleware_types_scopes.js) | The 5 Types of Middleware: App-level, Router-level, Route-level & Built-in | `npm run mw:2` | http://localhost:4002 |
| **3 (Medium)** | [03_validation_middleware.js](file:///e:/Backend/04_middleware/steps/03_validation_middleware.js) | Request validation using `express-validator`, reusable error handlers, sanitization | `npm run mw:3` | http://localhost:4003 |
| **4 (Medium-Hard)** | [04_async_error_handling.js](file:///e:/Backend/04_middleware/steps/04_async_error_handling.js) | The async promise rejection trap, `asyncHandler` wrapper & 4-parameter error handler | `npm run mw:4` | http://localhost:4004 |
| **5 (Advanced)** | [05_custom_errors_architecture.js](file:///e:/Backend/04_middleware/steps/05_custom_errors_architecture.js) | `AppError` class hierarchy, Operational vs Programmer errors, Dev vs Prod modes | `npm run mw:5` | http://localhost:4005 |

> 📖 **Full Cheatsheet & Top 5 Interview Questions:** See [steps/README.md](file:///e:/Backend/04_middleware/steps/README.md)

---

## 🚀 Original Legacy Files (Maintained for Compatibility)
- `01_simple_middleware.js` — Basic request logger (`npm run step17`)
- `02_validation_middleware.js` — Basic express-validator (`npm run step18`)
- `03_async_error_handling.js` — Basic asyncHandler (`npm run step19`)
- `04_custom_errors.js` — Basic AppError classes (`npm run step20`)
- `05_creative_master_app.js` — Full DevPulse Issue & Bug Tracker with PostgreSQL (`npm run step21`)
