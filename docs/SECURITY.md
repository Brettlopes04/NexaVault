# NEXAVAULT — Security & Privacy Architecture

## 1. Authentication & Cookie Hardening
- Passwords are salted with 12 rounds of bcrypt.
- JWT session tokens are signed with HMAC-SHA256 (`jose`) and transmitted in HTTP-only, SameSite=Lax, Secure cookies.

## 2. Access Control & Authorization
- Ownership validation: Every API route verifies that the file/folder belongs to `user.userId` before granting read/write access.
- Insecure Direct Object Reference (IDOR) attempts are blocked automatically by database scoping.

## 3. Cryptographically Secure Sharing
- Share links use 128-bit random hex tokens (`crypto.randomBytes(16)`).
- Raw bucket URLs and physical object keys are never exposed in public share links.
- Supports optional password protection (bcrypt hashed) and custom expiration dates.
