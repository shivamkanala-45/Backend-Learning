# 🛡️ Step 22-26: The Complete Backend Authentication Guide

Welcome to the comprehensive Authentication module. This directory provides deep, production-grade code, interactive web dashboards, and practical attack mitigation tutorials across the 4 foundational pillars of web security:

1. **Passwords & Hashing** (`01_passwords_and_hashing.js`)
2. **HTTP Cookies & Security Flags** (`02_cookies.js`)
3. **Sessions & Stateful Authentication** (`03_sessions.js`)
4. **JSON Web Tokens (JWT) & Dual-Token Architecture** (`04_jwt_authentication.js`)
5. **Unified Authentication Master Application** (`05_auth_master_app.js`)

---

## 🚀 Quick Start Commands

Run any of the steps directly with npm:

```bash
# 1. Passwords, Salting, Bcrypt & Benchmarks (Master Hub)
npm run step22
npm run pass:1       # Hashing vs Encryption & Fast Hashes
npm run pass:2       # Salting & Rainbow Tables
npm run pass:3       # Bcrypt Anatomy & Cost Factors (2^N)
npm run pass:4       # Verification & Timing Attacks
npm run pass:5       # Native Scrypt & Memory-Hard Hashing

# 2. Cookies, HttpOnly, Signed Cookies & Tampering (Master Hub)
npm run step23
npm run cookie:1     # Cookie Basics & Lifecycle (Port 7001)
npm run cookie:2     # HttpOnly & Secure Flags (Port 7002)
npm run cookie:3     # Signed Cookies & Tampering Detection (Port 7003)
npm run cookie:4     # SameSite & CSRF Defense (Port 7004)
npm run cookie:5     # Production Architecture: Cart & Prefs (Port 7005)

# 3. Express Sessions, Stateful Auth & Fixation Defense (Master Hub)
npm run step24
npm run session:1    # Basic Session & Visit Counter (Port 3001)
npm run session:2    # Authentication, Login & 2-Step Logout (Port 3002)
npm run session:3    # Session Fixation & Regeneration Defense (Port 3003)
npm run session:4    # RBAC Roles & Rolling Expiry (Port 4004)
npm run session:5    # Production Stores (Redis) & Multi-Device (Port 3005)

# 4. JSON Web Tokens (JWT), Bearer Auth & Refresh Tokens (Master Hub)
npm run step25
npm run jwt:1        # JWT Fundamentals, Anatomy & Signature (Port 6001)
npm run jwt:2        # Bearer Auth Middleware (Port 6002)
npm run jwt:3        # Roles & RBAC Matrix (Port 6003)
npm run jwt:4        # Data Ownership & IDOR Protection (Port 6004)
npm run jwt:5        # Dual-Token & Revocation Architecture (Port 6005)

# 5. Master Suite (All 4 Pillars in a Unified Architecture)
npm run step26       # Unified Tabbed Monolith (Port 3000)
npm run master:1     # Pillar 1: Passwords & Scrypt (Port 8001)
npm run master:2     # Pillar 2: Cookies & Flags (Port 8002)
npm run master:3     # Pillar 3: Express Sessions (Port 8003)
npm run master:4     # Pillar 4: Stateless JWT (Port 8004)
npm run master:5     # Pillar 5: Sessions vs JWT Showdown (Port 8005)

# 6. Login, JWT Middleware, Task Ownership & Roles
npm run step27
```

Open your browser at `http://localhost:3000` to interact with the live lab for each step!

---

## 📚 Architectural Summary of the 4 Pillars

### 1. Passwords & Hashing
- **Hashing vs Encryption**: Hashing is a one-way mathematical trapdoor; encryption is two-way and reversible with a key. Passwords must **never** be encrypted—they must be **hashed**.
- **The Danger of Fast Hashes (MD5, SHA-1, SHA-256)**: Fast hashes were designed for file checksums, not passwords. Modern GPUs calculate over **10 billion SHA-256 hashes per second**, making brute-force and rainbow table lookups trivial.
- **Why Salting Matters**: A cryptographically random salt prevents rainbow table attacks and guarantees that two users with the same password ("password123") have completely different hashes in your database.
- **Bcrypt & Cost Factors**: Bcrypt is intentionally slow and CPU-intensive. Cost factor 10 means $2^{10} = 1,024$ rounds. Cost factor 12 means $2^{12} = 4,096$ rounds.
- **Timing Attacks**: Comparing strings with standard `===` operators leaks timing information because execution stops on the first mismatched character. Bcrypt uses constant-time comparisons (`crypto.timingSafeEqual`).

### 2. HTTP Cookies & Security Flags
Because HTTP is stateless, cookies enable servers to associate subsequent requests with a client.
- `httpOnly: true`: Blocks client-side JavaScript (`document.cookie`) from reading the cookie. **Critical defense against XSS cookie theft**.
- `secure: true`: Directs the browser to only transmit the cookie over encrypted HTTPS channels.
- `sameSite`:
  - `'Strict'`: Cookie is strictly withheld on cross-site requests.
  - `'Lax'`: Cookie is sent on safe top-level navigations (clicking a link), but withheld on cross-site POST submissions. **Critical defense against CSRF attacks**.
- `signed: true`: Attaches an HMAC-SHA256 signature using a server-side secret key (`s:data.signature`). Any client-side tampering invalidates the signature and is rejected by `req.signedCookies`.

### 3. Express Sessions (Stateful Authentication)
- **The "Coat Check" Architecture**:
  - The client receives an opaque Session ID cookie (`connect.sid`).
  - The server stores the user's data (permissions, profile, shopping cart) in memory or a database (Redis / PostgreSQL).
  - Every request looks up the Session ID in the server's session store.
- **Session Fixation Defense**: Always call `req.session.regenerate()` immediately upon successful login to invalidate any pre-seeded session identifier.
- **Instant Revocation**: Sessions can be instantly invalidated from the server by calling `req.session.destroy()` or deleting the key from Redis.

### 4. JWT - JSON Web Tokens (Stateless Authentication)
- **The "Cryptographic Passport" Architecture**:
  - A JWT contains 3 dot-separated Base64URL parts: `Header.Payload.Signature`.
  - The server signs the token using a secret key.
  - The server verifies incoming tokens **statelessly** without needing to look up each request in a database.
- **Crucial Warning**: JWT payloads are **encoded**, NOT encrypted. Anyone can decode the payload on [jwt.io](https://jwt.io). Never store passwords, secrets, or sensitive PII in the JWT payload!
- **Dual-Token Pattern**:
  - **Access Token**: Short lifespan (e.g., 15 minutes). Sent in `Authorization: Bearer <token>`.
  - **Refresh Token**: Long lifespan (e.g., 7 days). Stored in a secure `httpOnly` cookie or database whitelist. Used to acquire new Access Tokens without prompting the user to log in again.

---

## ⚔️ Sessions vs JWT: Which One Should You Use?

| Feature | 🗄️ Sessions (Stateful) | 🎟️ JWT (Stateless) |
| :--- | :--- | :--- |
| **Server Storage** | High (Server RAM / Redis) | Zero (Stored inside token) |
| **Revocation** | Instantaneous | Difficult (valid until `exp` unless blacklisted) |
| **Horizontal Scaling** | Requires shared Redis or sticky sessions | Trivial (any server with secret can verify) |
| **Payload Visibility** | Opaque (Client sees only random ID) | Readable Base64 (Anyone can decode payload) |
| **Network Overhead** | Tiny (~50 bytes cookie) | Larger (~300 - 800 bytes HTTP header) |
| **Best For** | Monoliths, Admin Dashboards, Banking | Microservices, Mobile Apps, High-scale REST APIs |

---

## 🛡️ Security Best Practices Checklist

- [x] **Always Salt & Hash passwords** using Bcrypt (`rounds >= 10`) or Argon2 / Scrypt.
- [x] **Always set `httpOnly: true`** on authentication cookies to mitigate XSS attacks.
- [x] **Always set `sameSite: 'lax'` or `'strict'`** on cookies to mitigate CSRF attacks.
- [x] **Regenerate session IDs on login** (`req.session.regenerate()`) to block session fixation.
- [x] **Keep JWT Access Tokens short-lived** (5 - 15 minutes) and implement Refresh Token rotation.
- [x] **Store Refresh Tokens in HttpOnly cookies**, never in `localStorage` or `sessionStorage`.
- [x] **Never place sensitive secrets** (passwords, credit card numbers) in a JWT payload.
