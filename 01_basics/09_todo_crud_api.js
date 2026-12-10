// -------------------------------------------------------------
// 🚀 09. Full CRUD REST API (GET, POST, PUT, PATCH, DELETE)
// -------------------------------------------------------------

require("dotenv").config();
const express = require("express");

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware to parse JSON body
app.use(express.json());

// Sample in-memory database of tasks
let tasks = [
  { id: 1, title: "Learn Node.js", done: false },
  { id: 2, title: "Build REST API", done: true }
];

// --- 1. GET /tasks (Supports filtering by query param: ?done=true or ?done=false) ---
app.get("/tasks", (req, res) => {
  const { done } = req.query;
  if (done === undefined) return res.json(tasks);
  res.json(tasks.filter((t) => String(t.done) === done));
});

// --- 2. GET /tasks/:id (Fetch single task by ID) ---
app.get("/tasks/:id", (req, res) => {
  const task = tasks.find((t) => t.id === Number(req.params.id));
  if (!task) return res.status(404).json({ error: "Task not found" });
  res.json(task);
});

// --- 3. POST /tasks (Create a new task) ---
app.post("/tasks", (req, res) => {
  const newTask = { ...req.body, id: tasks.length ? tasks[tasks.length - 1].id + 1 : 1 };
  tasks.push(newTask);
  res.status(201).json(newTask);
});

// --- 4. PUT /tasks/:id (Full Replacement of a task) ---
app.put("/tasks/:id", (req, res) => {
  const task = tasks.find((t) => t.id === Number(req.params.id));
  if (!task) return res.status(404).json({ error: "Task not found" });

  const { title, done } = req.body;
  if (title === undefined || done === undefined) {
    return res.status(400).json({ error: "PUT requires full replacement (both title and done fields)" });
  }

  task.title = title;
  task.done = done;
  res.json(task);
});

// --- 5. PATCH /tasks/:id (Partial Update of a task) ---
app.patch("/tasks/:id", (req, res) => {
  const task = tasks.find((t) => t.id === Number(req.params.id));
  if (!task) return res.status(404).json({ error: "Task not found" });

  // PATCH updates only the specific fields provided in req.body
  if (req.body.title !== undefined) task.title = req.body.title;
  if (req.body.done !== undefined) task.done = req.body.done;

  res.json({ message: "Task patched successfully", task });
});

// --- 6. DELETE /tasks/:id (Delete a task by ID) ---
app.delete("/tasks/:id", (req, res) => {
  const index = tasks.findIndex((t) => t.id === Number(req.params.id));
  if (index === -1) return res.status(404).json({ error: "Task not found" });

  tasks.splice(index, 1); // splice(start, deleteCount) and tasks.splice(1, 1, "DSA"); also can insert
  res.status(204).end();
});

// --- Start Server ---
app.listen(PORT, () => {
  console.log(`=================================================`);
  console.log(`🚀 CRUD API Server running on http://localhost:${PORT}`);
  console.log(`Test GET all  : http://localhost:${PORT}/tasks`);
  console.log(`Test GET one  : http://localhost:${PORT}/tasks/1`);
  console.log(`Test Query    : http://localhost:${PORT}/tasks?done=true`);
  console.log(`=================================================`);
});

// =============================================================================
// 📖 LINE-BY-LINE FULL DETAILED EXPLANATION OF THIS ENTIRE FILE
// =============================================================================
/*
 * LINE 5: require("dotenv").config();
 * -----------------------------------------------------------------------------
 * • What it does: Loads environment variables from the local .env file into process.env.
 *
 * LINE 6-9: Express initialization and Port setup.
 *
 * LINE 12: app.use(express.json());
 * -----------------------------------------------------------------------------
 * • Parses incoming JSON request payloads for POST, PUT, and PATCH routes into req.body.
 *
 * LINES 15-18: let tasks = [...];
 * -----------------------------------------------------------------------------
 * • In-memory datastore containing sample task objects with id, title, and done fields.
 *
 * LINES 21-25: app.get("/tasks", ...) - READ ALL / FILTER
 * -----------------------------------------------------------------------------
 * • Extracts '?done=' from req.query.
 * • If absent (undefined), returns all tasks.
 * • If provided (e.g. '?done=true'), filters tasks by comparing boolean-to-string
 *   representation to match query string values.
 *
 * LINES 28-32: app.get("/tasks/:id", ...) - READ ONE
 * -----------------------------------------------------------------------------
 * • Converts req.params.id to a Number.
 * • Uses Array.find(). If not found, sends 404 Not Found error JSON; otherwise returns task.
 *
 * LINES 35-39: app.post("/tasks", ...) - CREATE
 * -----------------------------------------------------------------------------
 * • Spread syntax ({ ...req.body }) clones user-supplied properties (title, done).
 * • ID Generation: Safely determines next incremental integer ID.
 * • Appends to array with tasks.push() and responds with HTTP 201 Created.
 *
 * LINES 42-54: app.put("/tasks/:id", ...) - FULL REPLACEMENT UPDATE
 * -----------------------------------------------------------------------------
 * • REST Semantics of PUT: PUT requires replacing the ENTIRE object.
 * • If either 'title' or 'done' is missing in req.body, returns 400 Bad Request error.
 * • Replaces all attributes and returns updated object with 200 OK.
 *
 * LINES 57-66: app.patch("/tasks/:id", ...) - PARTIAL UPDATE
 * -----------------------------------------------------------------------------
 * • REST Semantics of PATCH: Only updates the SPECIFIC fields supplied in req.body.
 * • Checks if title or done is explicitly provided (!== undefined) before modifying.
 *
 * LINES 69-75: app.delete("/tasks/:id", ...) - DELETE
 * -----------------------------------------------------------------------------
 * • Finds index with Array.findIndex(). Returns 404 if item doesn't exist.
 * • tasks.splice(index, 1): Removes 1 element at the found index from array in-place.
 * • res.status(204).end(): Sends HTTP Status 204 No Content (standard for deletion,
 *   meaning success without response body).
 * =============================================================================
 */

