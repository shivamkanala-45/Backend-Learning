// -------------------------------------------------------------
// 🚀 08. Query Parameters: req.query
// -------------------------------------------------------------
// Query parameters are sent after a '?' in the URL.
// Example: http://localhost:3000/api/products?category=electronics&maxPrice=600

const express = require('express');
const app = express();
const PORT = process.env.PORT || 3000;

// Sample Dataset
const products = [
  { id: 1, name: 'Laptop', category: 'electronics', price: 1000 },
  { id: 2, name: 'Phone', category: 'electronics', price: 500 },
  { id: 3, name: 'T-Shirt', category: 'clothing', price: 25 },
  { id: 4, name: 'Jeans', category: 'clothing', price: 60 }
];

// --- GET Route supporting Query Parameters ---
app.get('/api/products', (req, res) => {
  // Access query parameters using req.query
  const { category, maxPrice } = req.query;

  let filteredProducts = products;

  // 1. Filter by category if category query param is present
  if (category) {
    filteredProducts = filteredProducts.filter(
      p => p.category.toLowerCase() === category.toLowerCase()
    );
  }

  // 2. Filter by maxPrice if maxPrice query param is present
  if (maxPrice) {
    filteredProducts = filteredProducts.filter(
      p => p.price <= parseFloat(maxPrice)
    );
  }

  res.json({
    success: true,
    queryReceived: req.query, // Echoes back whatever query params were sent
    totalMatches: filteredProducts.length,
    data: filteredProducts
  });
});

// --- Start Server ---
app.listen(PORT, () => {
  console.log(`=================================================`);
  console.log(`🚀 Server listening on http://localhost:${PORT}`);
  console.log(`Test 1 (All)      : http://localhost:${PORT}/api/products`);
  console.log(`Test 2 (Category) : http://localhost:${PORT}/api/products?category=electronics`);
  console.log(`Test 3 (Max Price): http://localhost:${PORT}/api/products?maxPrice=500`);
  console.log(`Test 4 (Combined) : http://localhost:${PORT}/api/products?category=electronics&maxPrice=600`);
  console.log(`=================================================`);
});

// =============================================================================
// 📖 LINE-BY-LINE FULL DETAILED EXPLANATION OF THIS ENTIRE FILE
// =============================================================================
/*
 * LINE 4-5: Query String Concept:
 * -----------------------------------------------------------------------------
 * • What is a query string? Part of a URL that starts after '?' with key=value pairs,
 *   separated by '&'. Example: ?category=electronics&maxPrice=600
 * • Difference between req.params and req.query:
 *     - req.params is for MANDATORY IDENTIFIERS (e.g., /users/:id -> specifies WHICH user).
 *     - req.query is for OPTIONAL MODIFIERS (e.g., /users?sort=name&page=2 -> filters,
 *       sorts, searches, or paginates data).
 *
 * LINES 12-17: const products = [...];
 * -----------------------------------------------------------------------------
 * • Mock catalog with various categories and prices.
 *
 * LINE 20: app.get('/api/products', (req, res) => { ... });
 * -----------------------------------------------------------------------------
 * • Notice the route path has NO colons (:). The endpoint is just '/api/products'.
 *   Express automatically populates 'req.query' with any parameters provided after '?'.
 *
 * LINE 22: const { category, maxPrice } = req.query;
 * -----------------------------------------------------------------------------
 * • Destructures query parameters. If the user didn't include '?category=...',
 *   the 'category' variable simply becomes undefined.
 *
 * LINE 24: let filteredProducts = products;
 * -----------------------------------------------------------------------------
 * • Starts with a reference to the full list. Filters are applied progressively.
 *
 * LINES 27-31: if (category) { filteredProducts = filteredProducts.filter(...); }
 * -----------------------------------------------------------------------------
 * • Dynamic filtering: If category was supplied, keep only products matching it.
 *
 * LINES 34-38: if (maxPrice) { filteredProducts = filteredProducts.filter(...); }
 * -----------------------------------------------------------------------------
 * • Numeric filtering: Converts string maxPrice to float and filters products
 *   with price <= maxPrice.
 *
 * LINES 40-45: res.json({ ... });
 * -----------------------------------------------------------------------------
 * • Returns JSON response containing metadata (queryReceived, totalMatches) and data.
 * =============================================================================
 */

