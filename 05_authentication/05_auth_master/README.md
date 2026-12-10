# 👑 Authentication Master Architecture Suite

Welcome to the **Unified Authentication Master Suite**! This directory consolidates the four core authentication pillars—**Passwords & Cryptography**, **HTTP Cookies & Security Flags**, **Stateful Express Sessions**, and **Stateless JSON Web Tokens (JWT)**—into 5 progressive, interactive, and benchmarkable applications.

---

## 🗺️ Master Roadmap & Runnable Suites

| Pillar | Focus | File | Port | Run Command |
|---|---|---|---|---|
| **01** | Passwords, Scrypt & Timing Defense | `01_passwords_suite.js` | `8001` | `npm run master:1` |
| **02** | Cookies, HttpOnly & HMAC Signing | `02_cookies_suite.js` | `8002` | `npm run master:2` |
| **03** | Express Sessions & Stateful Auth | `03_sessions_suite.js` | `8003` | `npm run master:3` |
| **04** | Stateless JWT & Dual-Token Refresh | `04_jwt_suite.js` | `8004` | `npm run master:4` |
| **05** | Sessions vs JWT: The Live Showdown | `05_sessions_vs_jwt_showdown.js` | `8005` | `npm run master:5` |

---

## ⚖️ The Definitive Architectural Decision Matrix

```
                        WHICH AUTH MODEL TO CHOOSE?
                                     │
                    Is your app a Microservices cluster
                     or native iOS / Android mobile API?
                                     │
                      ┌──────────────┴──────────────┐
                     YES                            NO
                      │                             │
             Stateless JWT                Do you require INSTANT
         (Dual-Token Architecture)         session revocation / bans?
                      │                             │
                      │                       ┌─────┴─────┐
                      │                      YES          NO
                      │                       │           │
                      │               Redis Sessions   Sessions or JWT
                      │               (Stateful Auth)
                      │
           Access Token (15m in RAM)
                      +
           Refresh Token (7d in HttpOnly Cookie)
```

---

## 🎯 Top 5 System Design & Architect Interview Questions

### Q1: What is the "Dual-Token Architecture" and why is it superior to storing an access token in localStorage?
> **Answer:** In Dual-Token Architecture:
> 1. A short-lived **Access Token** (10–15 mins) is kept in volatile JavaScript memory (never touching `localStorage`). It is sent in the `Authorization: Bearer` header on API calls.
> 2. A long-lived **Refresh Token** (7–30 days) is stored in an `httpOnly: true, secure: true, sameSite: 'strict'` cookie.
> 3. This delivers the highest security: Even if an XSS attack occurs, the attacker cannot steal the refresh token from JavaScript. When the access token expires, a silent background call to `/api/jwt/refresh` rotates the token without user disruption.

### Q2: Why is comparing passwords using `===` considered a dangerous security bug?
> **Answer:** The JavaScript `===` operator performs byte-by-byte comparison and exits early on the first mismatched character. An attacker can record microsecond network latency differences across millions of requests to guess the password character by character (a **side-channel timing attack**). `bcrypt.compare()` and Node's `crypto.timingSafeEqual()` compare in constant time ($O(1)$) regardless of where mismatches occur.

### Q3: What is Session Fixation and how do we prevent it in Express?
> **Answer:** Session Fixation occurs when an attacker establishes an unauthenticated session ID on a target browser (e.g., via a malicious URL parameter or shared terminal) and waits for the victim to log in. If the server does not change the session identifier upon login, the attacker uses the known session ID to hijack the authenticated account. To prevent this, always call `req.session.regenerate()` immediately upon successful credential validation.

### Q4: How do you handle database scaling when storing user sessions?
> **Answer:** Never use process memory (`MemoryStore`) in production. Instead:
> 1. Deploy a **Redis Cluster** dedicated to session storage.
> 2. Use `connect-redis` with Express to offload session reads and writes to Redis.
> 3. Leverage Redis native `EXPIRE` TTLs to automatically garbage-collect stale sessions without cron jobs or table locks.

### Q5: What is the hybrid approach used by companies like Netflix and Spotify?
> **Answer:** They use **Stateless JWTs for inter-service communication** between microservices (validated with asymmetric RS256 public keys) paired with **Stateful Redis Session/Token Registries at the API Gateway**. The edge gateway checks the token status and device whitelist, strips external metadata, and forwards the authenticated request downstream with zero internal database bottlenecks.
