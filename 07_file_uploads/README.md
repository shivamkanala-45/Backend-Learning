# 📦 File Uploads & Multer Architecture Guide

Welcome to **`07_file_uploads/`**! This module covers why `express.json()` cannot handle binary files, how HTTP `multipart/form-data` boundaries work under the hood, how **Multer** handles `diskStorage` and `memoryStorage` (`upload.single()` / `upload.array()`), and how to integrate uploads into a layered **Router → Controller → Service → PostgreSQL** backend with **JWT user ownership**.

---

## 🗺️ Study Order & Labs

| Step | File | Concepts Covered | Port | Run Command |
|---|---|---|---|---|
| **01** | [01_why_not_json_and_multipart.js](file:///e:/Backend/07_file_uploads/01_why_not_json_and_multipart.js) | JSON vs binary data, `express.json()` limits, `multipart/form-data`, boundary separators & raw part dissection | `9201` | `npm run upload:1` |
| **02** | [02_multer_storage_single_array.js](file:///e:/Backend/07_file_uploads/02_multer_storage_single_array.js) | Multer middleware, `diskStorage` vs `memoryStorage`, unique UUID filenames, `req.file` metadata, `upload.single()` & `upload.array()` | `9202` | `npm run upload:2` |
| **03** | [03_multer_mvc_pg_ownership.js](file:///e:/Backend/07_file_uploads/03_multer_mvc_pg_ownership.js) | Upload routes, Controller & Service layers, PostgreSQL filename metadata storage, and JWT user ownership (IDOR protection) | `9203` | `npm run upload:3` |

*(For Step 03, set `USE_POSTGRES=true` to use your live PostgreSQL instance, or run directly with the built-in PG simulator.)*

---

## 🏛️ Production Upload Flow (Step 03)

```text
POST /api/files (multipart/form-data + Authorization: Bearer <jwt>)
   │
   ▼
[ authenticate ]      ──► Verify JWT BEFORE writing any file to disk! (401 if invalid)
   │
   ▼
[ upload.single() ]   ──► Validate MIME & size limits, generate UUID filename, set req.file
   │
   ▼
[ fileController ]    ──► Extract req.file & req.userId, return 201 JSON
   │
   ▼
[ fileService ]       ──► Cleanup disk file on error, enforce ownership on download/delete
   │
   ▼
[ fileModel + PG ]    ──► Store metadata & stored_filename ($1..$5) in uploaded_files table
```

---

## 💡 Key Takeaways

1. **Never use `express.json()` or Base64-in-JSON for files:** `multipart/form-data` streams binary chunks efficiently using `--boundary` separators without ~33% Base64 bloat.
2. **Never trust `file.originalname` on disk:** Always generate a unique filename (`crypto.randomUUID()`) to stop overwrites and path traversal (`../../`).
3. **Store filenames in PostgreSQL, not binary blobs:** Save `{ user_id, original_name, stored_filename, mime_type, size_bytes }` in SQL and keep bytes on disk or object storage (S3/R2).
4. **Enforce ownership on every download and delete:** Query `WHERE id = $1 AND user_id = $2` and return `404` on mismatch to block IDOR file enumeration.
