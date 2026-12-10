# 🎟️ JSON Web Tokens (JWT) & Stateless Auth: Step-by-Step Curriculum

> **Welcome to the Complete JWT & Authorization Deep Dive!**  
> JSON Web Tokens are the industry gold standard for modern, stateless API authentication across microservices, mobile apps, and single-page applications (React, Vue, Next.js).
> 
> This directory divides JWT security into **5 progressive, standalone lessons** from core fundamentals to production-ready enterprise architectures. Every single lesson includes an **independent, runnable Express server**, **detailed comments**, and an **interactive visual frontend**!

---

## 🗺️ Progressive Roadmap

```
Level 1: Fundamentals & Anatomy (header.payload.signature, base64Url & tampering)
   │
   ▼
Level 2: Bearer Authentication (Authorization: Bearer <token> & authenticate middleware)
   │
   ▼
Level 3: Roles & RBAC (Stateless claims, 401 Unauthorized vs 403 Forbidden)
   │
   ▼
Level 4: Data Ownership & IDOR (WHERE user_id = req.user.userId & 404 security rules)
   │
   ▼
Level 5: Dual-Token Architecture (Access Token + HttpOnly Refresh Cookie & Revocation)
```

---

## 📂 Step-by-Step Breakdown

### 🟢 [01_jwt_fundamentals_anatomy.js](file:///e:/Backend/05_authentication/04_jwt/01_jwt_fundamentals_anatomy.js) — *Level 1: Core Fundamentals & Anatomy*
- **The "Digital Passport" Mental Model:** Why stateless tokens eliminate database session lookups.
- **The 3 Parts of a JWT:**
  - `Header`: Algorithm & Token Type (Base64Url encoded).
  - `Payload`: Claims, timestamps (`iat`, `exp`), and user data (Base64Url encoded).
  - `Signature`: HMAC-SHA256 of Header + Payload using server secret.
- **Fatal Misconception:** JWT payloads are **encoded, NOT encrypted**! Never store passwords or secrets inside.
- **Frontend:** Interactive JWT token builder, visual segment highlighter, and a live tampering simulator.
- **Run Command:**
  ```bash
  npm run jwt:1
  ```

---

### 🟡 [02_jwt_auth_middleware.js](file:///e:/Backend/05_authentication/04_jwt/02_jwt_auth_middleware.js) — *Level 2: Authentication Middleware*
- **The `Authorization: Bearer <token>` Pattern:** Extracting and parsing tokens from HTTP headers.
- **The `authenticateToken` Middleware:** `jwt.verify(token, SECRET)`, error classification (`TokenExpiredError` vs `JsonWebTokenError`), and attaching `req.user = decoded`.
- **Frontend:** User login form to generate tokens and a 3-scenario protected profile tester (Valid Token vs Missing Token vs Tampered Token).
- **Run Command:**
  ```bash
  npm run jwt:2
  ```

---

### 🟠 [03_jwt_roles_and_rbac.js](file:///e:/Backend/05_authentication/04_jwt/03_jwt_roles_and_rbac.js) — *Level 3: Role-Based Access Control (RBAC)*
- **Stateless RBAC:** Checking permissions using claims embedded inside verified tokens without database queries.
- **The Two-Step Middleware Chain:** `authenticateToken` -> `requireRole(['admin', 'moderator'])` -> Controller.
- **401 Unauthorized vs 403 Forbidden:**
  - `401`: "Who are you?" (Missing or expired token).
  - `403`: "We know who you are, but you don't have permission!" (Wrong role).
- **Frontend:** Instant role switcher (User vs Moderator vs Admin) testing 3 distinct permission endpoints.
- **Run Command:**
  ```bash
  npm run jwt:3
  ```

---

### 🟣 [04_jwt_resource_ownership.js](file:///e:/Backend/05_authentication/04_jwt/04_jwt_resource_ownership.js) — *Level 4: Data Ownership & IDOR Protection*
- **What is IDOR (Insecure Direct Object Reference)?** How attackers change resource IDs in URLs to read other users' private data.
- **Wiring `userId` into Queries:** Enforcing ownership strictly with `WHERE id = $id AND user_id = $userId`.
- **The Golden Security Secret: Why 404 instead of 403?**
  - Returning 403 reveals that a private resource exists, allowing ID enumeration attacks.
  - Returning 404 conceals resource existence completely!
- **Frontend:** Multi-user task manager with cross-user IDOR access tests (Alice vs Bob vs Admin).
- **Run Command:**
  ```bash
  npm run jwt:4
  ```

---

### 🔴 [05_dual_token_refresh_architecture.js](file:///e:/Backend/05_authentication/04_jwt/05_dual_token_refresh_architecture.js) — *Level 5: Dual-Token Architecture & Revocation*
- **The Stateless Dilemma:** Once issued, a JWT cannot be revoked before it expires.
- **The Dual-Token Solution:**
  - **Access Token:** Short lifespan (e.g. 15 minutes) kept in JavaScript memory (never in localStorage to prevent XSS theft!).
  - **Refresh Token:** Long lifespan (e.g. 7 days) stored in an `HttpOnly` cookie and tracked in a server-side whitelist.
- **Silent Refresh Cycle:** Automatic token renewal when the access token expires without user re-login.
- **Instant Revocation:** Deleting the refresh token from the database instantly logs out the user across all devices.
- **Frontend:** Interactive Dual-Token dashboard with a live 20-second Access Token countdown, silent refresh button, and remote revocation.
- **Run Command:**
  ```bash
  npm run jwt:5
  ```

---

## 🎤 Top 5 JWT Interview Questions & Answers

### Q1: "What is a JWT and how does it differ from session-based authentication?"
> **Answer:** "A session is **stateful**—user state is stored on the server (in RAM or Redis), and the client is given only a Session ID cookie. The server must query storage on every request. A JWT is **stateless**—the user's identity and claims are encoded directly into the token and digitally signed with a secret key. When a client sends a JWT, the server verifies the mathematical signature without querying a database, making JWTs highly scalable across distributed microservices."

---

### Q2: "Can anyone read the contents of a JWT, and why is this safe?"
> **Answer:** "Yes, anyone can read the header and payload of a standard JWT because they are only **Base64Url encoded, NOT encrypted**. Anyone can paste a token into jwt.io to read its claims. However, it is secure because the **signature** guarantees integrity. If an attacker attempts to modify the payload (e.g. changing their role from 'user' to 'admin'), the cryptographic signature will not match, and `jwt.verify()` will immediately reject the token."

---

### Q3: "What is the Dual-Token (Access + Refresh) pattern and why is it used?"
> **Answer:** "Because JWTs are stateless, you cannot revoke a token before it expires without an external lookup. The Dual-Token pattern solves this:
> 1. An **Access Token** has a very short lifespan (e.g. 15 minutes) and is sent in the `Authorization: Bearer` header.
> 2. A **Refresh Token** has a long lifespan (e.g. 7 days), is stored in a secure `HttpOnly` cookie, and is tracked in a server-side whitelist.
> When the access token expires, the client uses the refresh token to silently obtain a new access token. If an account is compromised or a user logs out, the server revokes the refresh token, blocking any future renewals."

---

### Q4: "Where should you store JWTs on the client side?"
> **Answer:** "You should store the **Access Token in JavaScript memory (variables/state)** and the **Refresh Token in an `HttpOnly`, `Secure`, `SameSite: Lax/Strict` cookie**. Storing tokens in `localStorage` or `sessionStorage` leaves them vulnerable to Cross-Site Scripting (XSS) theft, as any malicious script injected into the page can access `localStorage.getItem('token')`."

---

### Q5: "What is an IDOR vulnerability in an API and how do you prevent it?"
> **Answer:** "An IDOR (Insecure Direct Object Reference) occurs when an API endpoint fetches a resource using a client-provided ID (e.g. `/api/notes/:id`) without verifying that the authenticated user owns that resource. To prevent IDOR, we extract the verified `userId` from the JWT token and include it directly in the query: `WHERE id = $id AND user_id = $userId`. If no match is found, we return **HTTP 404 Not Found** (rather than 403) so the attacker cannot determine whether the resource ID exists."

---

## ⚡ Quick Running Commands

| Level | Focus | Command | Port |
|---|---|---|---|
| **1** | Fundamentals & Anatomy | `npm run jwt:1` | http://localhost:6001 |
| **2** | Bearer Auth Middleware | `npm run jwt:2` | http://localhost:6002 |
| **3** | Roles & RBAC Matrix | `npm run jwt:3` | http://localhost:6003 |
| **4** | Data Ownership & IDOR | `npm run jwt:4` | http://localhost:6004 |
| **5** | Dual-Token & Revocation | `npm run jwt:5` | http://localhost:6005 |
| **Master** | Dual-Token Master App | `npm run step25` | http://localhost:3000 |
| **Ownership** | Task Ownership & Roles Master | `npm run step27` | http://localhost:3000 |
