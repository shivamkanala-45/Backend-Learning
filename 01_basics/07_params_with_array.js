// -------------------------------------------------------------
// 🚀 07. Searching Data in Arrays using Route Parameters (req.params)
// -------------------------------------------------------------

const express = require('express');
const app = express();
const PORT = process.env.PORT || 3000;

// Sample Products Array
const products = [
  { id: 101, category: 'electronics', name: 'Laptop', price: 999 },
  { id: 102, category: 'electronics', name: 'Phone', price: 699 },
  { id: 201, category: 'clothing', name: 'Jacket', price: 120 },
  { id: 202, category: 'clothing', name: 'Shoes', price: 85 }
];

// --- GET Product by Category and ID ---
// Example URL: http://localhost:3000/products/electronics/101
app.get('/products/:category/:id', (req, res) => {
  const categoryParam = req.params.category.toLowerCase();
  const productIdParam = parseInt(req.params.id);

  // Find product matching both category and ID from the array
  const product = products.find(
    p => p.category === categoryParam && p.id === productIdParam
  );

  if (!product) {
    return res.status(404).json({
      success: false,
      message: `No product found in category "${categoryParam}" with ID ${productIdParam}`
    });
  }

  res.json({
    success: true,
    data: product
  });
});

// --- Start Server ---
app.listen(PORT, () => {
  console.log(`=================================================`);
  console.log(`🚀 Server listening on http://localhost:${PORT}`);
  console.log(`Test Laptop : http://localhost:${PORT}/products/electronics/101`);
  console.log(`Test Shoes  : http://localhost:${PORT}/products/clothing/202`);
  console.log(`=================================================`);
});

// =============================================================================
// 📖 LINE-BY-LINE FULL DETAILED EXPLANATION OF THIS ENTIRE FILE
// =============================================================================
/*
 * LINE 5-7: const express = require('express'); const app = express(); ...
 * -----------------------------------------------------------------------------
 * • Express application instantiation and port configuration.
 *
 * LINES 10-15: const products = [...];
 * -----------------------------------------------------------------------------
 * • Mock database containing products with id, category, name, and price fields.
 *
 * LINE 19: app.get('/products/:category/:id', (req, res) => { ... });
 * -----------------------------------------------------------------------------
 * • What it does: Defines a hierarchical resource route with two parameters:
 *     - :category captures the section (e.g. 'electronics', 'clothing')
 *     - :id captures the specific item ID (e.g. '101')
 *
 * LINE 20: const categoryParam = req.params.category.toLowerCase();
 * -----------------------------------------------------------------------------
 * • Normalization: Converts input category to lowercase so queries like
 *   '/products/Electronics/101' match 'electronics' reliably (case-insensitive).
 *
 * LINE 21: const productIdParam = parseInt(req.params.id);
 * -----------------------------------------------------------------------------
 * • Type conversion: Converts string "101" to integer 101.
 *
 * LINES 24-26: const product = products.find(p => p.category === ... && p.id === ...);
 * -----------------------------------------------------------------------------
 * • What it does: Multi-condition array filtering. Searches the array for an item
 *   matching BOTH the normalized category AND the integer product ID.
 *
 * LINES 28-33: if (!product) { return res.status(404).json(...); }
 * -----------------------------------------------------------------------------
 * • Error handling: Returns a formatted JSON error response with HTTP status 404
 *   if no matching item exists in the array.
 *
 * LINES 35-38: res.json({ success: true, data: product });
 * -----------------------------------------------------------------------------
 * • Success response: Sends standard JSend/REST envelope with status 200 OK and data.
 * =============================================================================
 */

