// -------------------------------------------------------------
// 🚀 05. Express Routes: Handling GET and POST Requests
// -------------------------------------------------------------

const express = require('express');
const app = express();
const PORT = process.env.PORT || 3000;

// 1. Middleware: Required so Express can understand JSON data sent in POST requests
app.use(express.json());

// Sample in-memory database (Array of user objects)
let users = [
  { id: 1, name: 'Alice', role: 'Developer' },
  { id: 2, name: 'Bob', role: 'Designer' }
];

// --- 2. GET Request (Read Data) ---
// Returns the list of users
app.get('/api/users', (req, res) => {
  res.json({
    success: true,
    total: users.length,
    data: users
  });
});

// --- 3. POST Request (Create Data) ---
// Receives JSON body from client and adds a new user
app.post('/api/users', (req, res) => {
  const { name, role } = req.body;

  // Simple validation check
  if (!name || !role) {
    return res.status(400).json({
      success: false,
      message: 'Both "name" and "role" are required!'
    });
  }

  const newUser = {
    id: users.length + 1,
    name,
    role
  };

  users.push(newUser);

  res.status(201).json({
    success: true,
    message: 'New user added successfully!',
    data: newUser
  });
});

// --- 4. Start Server ---
app.listen(PORT, () => {
  console.log(`=================================================`);
  console.log(`🚀 Server listening on http://localhost:${PORT}`);
  console.log(`Test GET : http://localhost:${PORT}/api/users`);
  console.log(`Test POST: http://localhost:${PORT}/api/users`);
  console.log(`=================================================`);
});

// =============================================================================
// 📖 LINE-BY-LINE FULL DETAILED EXPLANATION OF THIS ENTIRE FILE
// =============================================================================
/*
 * LINE 5-7: const express = require('express'); const app = express(); ...
 * -----------------------------------------------------------------------------
 * • Imports Express, creates the app instance, and sets the port with a fallback to 3000.
 *
 * LINE 10: app.use(express.json());
 * -----------------------------------------------------------------------------
 * • What it does: Mounts the built-in JSON body-parser middleware globally.
 * • Why it is required: By default, Express treats incoming POST/PUT request bodies
 *   as raw streams and leaves 'req.body' as 'undefined'. 'express.json()' intercepts
 *   requests with 'Content-Type: application/json', parses the raw JSON string into
 *   a native JavaScript object, and attaches it to 'req.body'.
 *
 * LINES 13-16: let users = [...];
 * -----------------------------------------------------------------------------
 * • What it does: Creates an in-memory array of objects simulating a database table.
 *
 * LINE 20: app.get('/api/users', (req, res) => { ... });
 * -----------------------------------------------------------------------------
 * • What it does: Handles HTTP GET requests to retrieve data (Read operation in CRUD).
 * • res.json(...): Formats the JavaScript object into JSON string, sets header
 *   'Content-Type: application/json', and sends it back with status 200 OK.
 *
 * LINE 30: app.post('/api/users', (req, res) => { ... });
 * -----------------------------------------------------------------------------
 * • What it does: Handles HTTP POST requests to create new resources (Create in CRUD).
 *
 * LINE 31: const { name, role } = req.body;
 * -----------------------------------------------------------------------------
 * • What it does: Object destructuring to extract 'name' and 'role' fields from req.body.
 *
 * LINES 34-39: if (!name || !role) { return res.status(400).json(...); }
 * -----------------------------------------------------------------------------
 * • What it does: Input Validation. Checks if either field is missing or empty.
 * • HTTP Status 400 Bad Request: Communicates that the client made an error in the request.
 * • 'return': Crucial! Prevents execution from continuing down to create a broken user.
 *
 * LINES 41-47: const newUser = { ... }; users.push(newUser);
 * -----------------------------------------------------------------------------
 * • What it does: Constructs the new user record with an incremental ID and appends
 *   it to the in-memory 'users' array.
 *
 * LINES 49-53: res.status(201).json(...);
 * -----------------------------------------------------------------------------
 * • What it does: Sends HTTP status 201 Created (the standard REST code for successful
 *   resource creation) along with confirmation data.
 * =============================================================================
 */

