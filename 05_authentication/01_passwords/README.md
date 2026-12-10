# 🔐 Password Security & Cryptographic Hashing: Step-by-Step Curriculum

> **Welcome to the Passwords & Hashing Deep Dive Guide!**  
> Storing user credentials securely is the #1 responsibility of any backend engineer. Instead of getting lost in a single 700-line monolithic file, this directory divides password security into **5 progressive, standalone lessons** from core fundamentals to modern enterprise standards.
> 
> Every single lesson includes an **independent, runnable Express server**, **detailed comments**, and an **interactive visual frontend**!

---

## 🗺️ Progressive Roadmap

```
Level 1: Fundamentals (Hashing vs Encryption & The Danger of Fast Hashes)
   │
   ▼
Level 2: Salting & Rainbow Tables (Why identical passwords must have unique hashes)
   │
   ▼
Level 3: Bcrypt Anatomy & Cost Factors ($2a$10$... and exponential 2^N scaling)
   │
   ▼
Level 4: Password Verification & Timing Attacks (bcrypt.compare() in constant-time)
   │
   ▼
Level 5: Modern Zero-Dependency Standards (Node.js native Scrypt & memory-hard functions)
```

---

## 📂 Step-by-Step Breakdown

### 🟢 [01_hashing_vs_encryption.js](file:///e:/Backend/05_authentication/01_passwords/01_hashing_vs_encryption.js) — *Level 1: Core Fundamentals*
- **Two-way Encryption vs One-way Hashing:** Why passwords must never be encrypted.
- **The Fast Hash Vulnerability:** Why MD5 and SHA-256 are dangerous for passwords (modern GPUs compute 10+ billion hashes per second).
- **Frontend:** Interactive algorithm comparison benchmarking Plaintext vs MD5 vs SHA-256 vs Bcrypt.
- **Run Command:**
  ```bash
  npm run pass:1
  ```

---

### 🟡 [02_salting_and_rainbow_tables.js](file:///e:/Backend/05_authentication/01_passwords/02_salting_and_rainbow_tables.js) — *Level 2: Salting & Rainbow Tables*
- **What is a Salt?** Unique cryptographically random bytes prepended to passwords.
- **Rainbow Tables:** How precomputed lookup dictionaries crack unsalted hashes in milliseconds.
- **The Guarantee:** Two users with the password `password123` produce completely different hashes.
- **Frontend:** Side-by-side simulator showing Alice and Bob registering with the same password under Unsalted SHA-256 vs Salted Bcrypt.
- **Run Command:**
  ```bash
  npm run pass:2
  ```

---

### 🟠 [03_bcrypt_cost_factors.js](file:///e:/Backend/05_authentication/01_passwords/03_bcrypt_cost_factors.js) — *Level 3: Bcrypt Anatomy & Cost Factors*
- **Anatomy of a Bcrypt Hash:**
  ```
  $2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy
  ├───┼──┼──────────────────────┼─────────────────────────────┤
  │   │  │                      └─ 31-char Checksum / Hash
  │   │  └─ 22-char 128-bit Salt in Radix-64
  │   └─ Cost Factor (10 = 2^10 = 1,024 rounds)
  └─ Algorithm (2a = bcrypt)
  ```
- **Exponential Cost Factor ($2^{\text{cost}}$):**
  - Cost 8 = 256 rounds (~15 ms)
  - Cost 10 = 1,024 rounds (~70 ms - Recommended Default)
  - Cost 12 = 4,096 rounds (~280 ms - High Security)
- **Frontend:** Interactive hash anatomy inspector & live benchmark table across cost rounds.
- **Run Command:**
  ```bash
  npm run pass:3
  ```

---

### 🟣 [04_password_verification_timing_attacks.js](file:///e:/Backend/05_authentication/01_passwords/04_password_verification_timing_attacks.js) — *Level 4: Verification & Timing Attacks*
- **How `bcrypt.compare()` works:** Extracts the salt and cost from the stored hash, hashes candidate password with those exact parameters, and evaluates equality.
- **Timing Attacks:** How standard string comparison (`===`) leaks character position by terminating on the first mismatch.
- **Constant-Time Evaluation:** Guaranteeing execution takes the exact same time regardless of match or mismatch.
- **Preventing Username Enumeration:** Generic "Invalid email or password" error messages.
- **Frontend:** Interactive login tester with real-time millisecond verification timing inspector.
- **Run Command:**
  ```bash
  npm run pass:4
  ```

---

### 🔴 [05_scrypt_and_argon2_modern.js](file:///e:/Backend/05_authentication/01_passwords/05_scrypt_and_argon2_modern.js) — *Level 5: Modern Scrypt & Memory-Hard Hashing*
- **ASIC / FPGA Hardware Cracking:** Why CPU-bound algorithms like Bcrypt (~4KB RAM footprint) can be parallelized on custom hardware.
- **Memory-Hard Functions:** Why algorithms like Scrypt and Argon2 require megabytes of RAM per hash, defeating custom hardware rigs.
- **Zero-Dependency Native Standard:** Using Node.js built-in `crypto.scrypt` and `crypto.timingSafeEqual()`.
- **Frontend:** Live head-to-head benchmark comparing Bcrypt vs Native Scrypt.
- **Run Command:**
  ```bash
  npm run pass:5
  ```

---

## 🎤 Top 5 Passwords & Hashing Interview Questions & Answers

### Q1: "What is the difference between encryption and hashing, and why do we hash passwords?"
> **Answer:** "Encryption is a two-way function where ciphertext can be decrypted back into plaintext using a secret key. If an attacker breaches the server and finds the key, all passwords are compromised. Hashing is a one-way mathematical transformation that is impossible to reverse. We store hashes so that even if the database is leaked, no one—not even the database administrator—can recover the user's original plaintext password."

---

### Q2: "Why shouldn't you use SHA-256 or MD5 for password storage?"
> **Answer:** "SHA-256 and MD5 are fast cryptographic hashes designed for data integrity and speed. Modern consumer GPUs can compute over 10 billion SHA-256 hashes per second. Attackers can brute-force standard 8-character passwords or use precomputed rainbow tables in minutes. Password storage requires slow, computationally expensive algorithms like Bcrypt or Scrypt that perform key stretching."

---

### Q3: "What is a salt, and what two attacks does it prevent?"
> **Answer:** "A salt is a cryptographically random value generated uniquely for each user and combined with their password before hashing. It prevents two major attacks:
> 1. **Identical Password Recognition:** Without a salt, two users with 'password123' share the exact same hash in the database.
> 2. **Rainbow Table Attacks:** Rainbow tables are precomputed dictionaries of hashes. Because the random salt changes the output completely, attackers cannot use precomputed tables and must crack each user's hash individually."

---

### Q4: "What does the cost factor (salt rounds) in Bcrypt mean?"
> **Answer:** "The cost factor determines the number of hashing iterations, scaled exponentially as $2^{\text{cost}}$. A cost factor of 10 means $2^{10} = 1,024$ rounds, while cost 12 means $2^{12} = 4,096$ rounds (4x slower). In production, 10 to 12 rounds is recommended (~70ms to 250ms), balancing user login speed with brute-force defense."

---

### Q5: "What is a timing attack in password verification and how is it mitigated?"
> **Answer:** "In standard string comparison (`===`), execution terminates on the first mismatched character. An attacker can measure subtle microsecond differences in server response time to guess passwords character by character. To mitigate this, libraries like Bcrypt and Node's `crypto.timingSafeEqual` use constant-time comparison, which always evaluates the entire string in identical time regardless of where the mismatch occurs."

---

## ⚡ Quick Running Commands

| Level | Topic | Command | Port |
|---|---|---|---|
| **1** | Hashing vs Encryption & Fast Hashes | `npm run pass:1` | http://localhost:5001 |
| **2** | Salting & Rainbow Tables | `npm run pass:2` | http://localhost:5002 |
| **3** | Bcrypt Anatomy & Cost Factors | `npm run pass:3` | http://localhost:5003 |
| **4** | Verification & Timing Attacks | `npm run pass:4` | http://localhost:5004 |
| **5** | Native Scrypt & Memory-Hard Functions | `npm run pass:5` | http://localhost:5005 |
| **Master** | All-in-One Master App | `npm run step22` | http://localhost:3000 |
