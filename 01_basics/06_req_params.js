// -------------------------------------------------------------
// 🚀 06. Route Parameters: req.params
// -------------------------------------------------------------

const express = require('express');
const app = express();
const PORT = process.env.PORT || 3000;

// Sample data (List of users)
const users = [
  { id: 1, name: 'Alice' },
  { id: 2, name: 'Bob' },
  { id: 3, name: 'Charlie' }
];

// --- 1. Single Route Parameter (:id) ---
// Route parameter is defined with a colon :id
app.get('/users/:id', (req, res) => {
  const userId = parseInt(req.params.id); // req.params.id gets value from URL
  const user = users.find(u => u.id === userId);

  if (!user) {
    return res.status(404).send('❌ User not found!');
  }

  res.send(`✅ User Found: ${user.name} (ID: ${user.id})`);
});

// --- 2. Multiple Route Parameters (:category and :id) ---
app.get('/products/:category/:id', (req, res) => {
  // req.params contains all dynamic URL values as key-value pairs
  res.json({
    category: req.params.category,
    productId: req.params.id
  });
});

// --- 3. Start Server ---
app.listen(PORT, () => {
  console.log(`=================================================`);
  console.log(`🚀 Server listening on http://localhost:${PORT}`);
  console.log(`Test 1 (Single Param)  : http://localhost:${PORT}/users/1`);
  console.log(`Test 2 (Multiple Params): http://localhost:${PORT}/products/electronics/101`);
  console.log(`=================================================`);
});

// =============================================================================
// 📖 LINE-BY-LINE FULL DETAILED EXPLANATION OF THIS ENTIRE FILE
// =============================================================================
/*
 * LINE 5-7: const express = require('express'); const app = express(); ...
 * -----------------------------------------------------------------------------
 * • Standard Express server setup and port definition.
 *
 * LINES 10-14: const users = [...];
 * -----------------------------------------------------------------------------
 * • An array of user records used to demonstrate searching by dynamic ID.
 *
 * LINE 18: app.get('/users/:id', (req, res) => { ... });
 * -----------------------------------------------------------------------------
 * • What ':id' means: The colon (:) tells Express that 'id' is a DYNAMIC ROUTE PARAMETER,
 *   not a literal string word. Whatever value appears after '/users/' will be captured.
 *
 * LINE 19: const userId = parseInt(req.params.id);
 * -----------------------------------------------------------------------------
 * • What it does: Extracts the dynamic parameter from req.params.
 * • ⚠️ Important Gotcha: All values inside req.params are ALWAYS STRINGS!
 *   If the URL is '/users/1', req.params.id is "1" (string), not 1 (number).
 *   parseInt() converts the string into an integer so strict equality (===) works.
 *
 * LINE 20: const user = users.find(u => u.id === userId);
 * -----------------------------------------------------------------------------
 * • What it does: Uses JavaScript's Array.find() method to search for a user whose
 *   id matches the parsed userId.
 *
 * LINES 22-24: if (!user) { return res.status(404).send('❌ User not found!'); }
 * -----------------------------------------------------------------------------
 * • What it does: Handles missing resources. If find() returns undefined, returns
 *   HTTP status 404 (Not Found).
 *
 * LINE 26: res.send(`✅ User Found: ${user.name} (ID: ${user.id})`);
 * -----------------------------------------------------------------------------
 * • What it does: Sends back a success string displaying the found user's details.
 *
 * LINE 30-36: app.get('/products/:category/:id', (req, res) => { ... });
 * -----------------------------------------------------------------------------
 * • What it does: Demonstrates MULTIPLE route parameters in a single URL path.
 * • How Express parses it: For '/products/electronics/101', req.params becomes
 *   { category: 'electronics', id: '101' }.
 * =============================================================================
 */

