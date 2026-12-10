# 🍪 HTTP Cookies & Security Mastery Guide

Welcome to the **HTTP Cookies & Security** module! This course breaks down stateless HTTP, the cookie jar lifecycle, security attributes (`httpOnly`, `secure`, `sameSite`), cryptographic HMAC-SHA256 signing, and production state architectures into 5 progressive, interactive runnable levels.

---

## 🗺️ Progressive Learning Roadmap

| Level | Topic | File | Port | Run Command |
|---|---|---|---|---|
| **01** | Cookie Basics & The Visitor Badge | `01_cookie_basics_lifecycle.js` | `7001` | `npm run cookie:1` |
| **02** | Security Flags: HttpOnly & Secure | `02_cookie_security_httponly_secure.js` | `7002` | `npm run cookie:2` |
| **03** | Signed Cookies & Tampering Detection | `03_signed_cookies_tampering.js` | `7003` | `npm run cookie:3` |
| **04** | SameSite Cookies & CSRF Defense | `04_samesite_csrf_defense.js` | `7004` | `npm run cookie:4` |
| **05** | Production Architecture (Cart & Prefs) | `05_cookie_preferences_cart_system.js` | `7005` | `npm run cookie:5` |

---

## 🏛️ Cookie Architecture & Lifecycle

```
CLIENT BROWSER                                          EXPRESS SERVER
      |                                                        |
      | --- 1. Initial Request (GET /) ----------------------> |
      |                                                        |
      | <--- 2. Response + Header: --------------------------- |
      |         Set-Cookie: user_id=123; HttpOnly; SameSite=Lax |
      |                                                        |
[Saved in Browser Cookie Jar]                                  |
      |                                                        |
      | --- 3. Subsequent Request: --------------------------> |
      |         Header: Cookie: user_id=123                    |
      |                                                   [cookieParser()]
      |                                                   req.cookies.user_id = 123
      |                                                        |
      | <--- 4. Clear Cookie: -------------------------------- |
      |         Set-Cookie: user_id=; Expires=Thu, 01 Jan 1970 |
```

---

## 🛡️ Critical Cookie Security Attributes Reference Table

| Flag | Values | Protection Provided | Production Rule |
|---|---|---|---|
| **`httpOnly`** | `true` \| `false` | **XSS Defense**: Blocks `document.cookie` access in JS. | Set to `true` for all session IDs, auth tokens, and sensitive data. |
| **`secure`** | `true` \| `false` | **MITM Defense**: Transmitted strictly over HTTPS. | Set to `true` in production (`process.env.NODE_ENV === 'production'`). |
| **`sameSite`** | `'Strict'` \| `'Lax'` \| `'None'` | **CSRF Defense**: Controls cross-site request sending. | Use `'Lax'` by default; `'Strict'` for high-security portals; `'None'` with `secure: true` for embedded iframes. |
| **`signed`** | `true` \| `false` | **Tamper Defense**: Appends HMAC-SHA256 signature (`s:val.sig`). | Use when storing unencrypted data on client that client must not modify. |

---

## 🎯 Top 5 Cookie Interview Questions & Model Answers

### Q1: What is the fundamental difference between `localStorage` and `httpOnly` Cookies for token storage?
> **Answer:** Any JavaScript running on the page can execute `localStorage.getItem('token')`. If the application suffers from a single Cross-Site Scripting (XSS) vulnerability, an attacker can exfiltrate all tokens immediately. Storing tokens in an `httpOnly: true` cookie prevents client-side JavaScript from reading the cookie entirely, neutralizing XSS token theft.

### Q2: What is the difference between a Signed Cookie and an Encrypted Cookie?
> **Answer:** 
> - **Signed Cookies (`signed: true`):** Guarantee **Integrity** and **Authenticity**. The underlying data remains visible in plain text to the client, but any unauthorized modification invalidates the HMAC-SHA256 signature, causing the server to reject the value.
> - **Encrypted Cookies:** Guarantee **Confidentiality** and **Integrity**. The payload is scrambled with symmetric encryption (e.g. AES-256-GCM), preventing the client from reading or modifying the data.

### Q3: How does `SameSite=Lax` prevent CSRF attacks?
> **Answer:** `SameSite: 'Lax'` blocks the browser from sending cookies on cross-origin `POST`, `PUT`, or `DELETE` requests. If an attacker on `evil.com` creates a hidden form that auto-submits a POST request to `bank.com/transfer`, the browser strips the cookie, preventing unauthorized execution.

### Q4: When is `SameSite=Strict` used over `SameSite=Lax`?
> **Answer:** `SameSite: 'Strict'` withholds cookies even when a user clicks a regular link from an external website or email. It is used in ultra-secure applications (e.g., banking admin dashboards, nuclear SCADA systems) where no third-party link referral should ever inherit the user's active authenticated session.

### Q5: What happens if a cookie exceeds 4KB in size?
> **Answer:** Browsers enforce a strict RFC specification limit of 4096 bytes (4KB) per cookie (including name, value, and attributes). If a server attempts to set a cookie larger than 4KB, modern browsers silently truncate or reject the cookie entirely. High-volume state should always be stored in server-side Redis sessions instead of giant cookies.
