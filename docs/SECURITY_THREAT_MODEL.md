# Security Threat Model: NexaVault + SecureVault

**Assessment Standard**: OWASP Application Security Verification Standard (ASVS) & STRIDE  
**Security Boundary**: Client-Side Zero-Knowledge vs. Untrusted Storage Subsystem

---

## 1. Adversary Capabilities & Threat Actors

| Threat Actor | Capabilities | Assumptions |
| :--- | :--- | :--- |
| **Malicious Network Observer (MitM)** | Can inspect or tamper with network packets if TLS fails. | TLS 1.3 / HTTPS encryption in transit prevents eavesdropping. Web Crypto ensures end-to-end ciphertext privacy even if TLS termination is intercepted. |
| **Compromised Database / Storage Admin** | Has complete read/write access to PostgreSQL/SQLite, object storage, and disk backups. | Cannot read plaintext passwords, notes, cards, or TOTP seeds because all payloads are encrypted with the client's $K_V$, which is never stored on the server. |
| **Malicious Authenticated User (IDOR)** | Attempts to read or modify other users' vault items by manipulating item UUIDs. | The backend verifies `item.userId === session.userId` on every query and mutation, rejecting cross-tenant access. |
| **Malicious Browser Extension / Co-located Script** | Attempts to read secrets from local memory or DOM. | Runtime limitation: Browser extensions with host permissions can inspect DOM. Countermeasures include clipboard auto-clear, masked inputs, memory zeroing, and vault auto-locking. |

---

## 2. Threat Analysis (STRIDE)

### A. Spoofing
- **Threat**: Attacker creates a forged JWT session.
- **Mitigation**: Sessions are cryptographically signed using HS256 with a 256-bit server-side secret (`JWT_SECRET`) stored in HTTP-only, SameSite=Lax cookies.

### B. Tampering
- **Threat**: Attacker modifies encrypted vault payloads in the database.
- **Mitigation**: Authenticated encryption with AES-256-GCM. The 128-bit authentication tag guarantees that any modification to ciphertext or associated data causes decryption to fail immediately.

### C. Repudiation
- **Threat**: Unauthorized modification or deletion of vault items without audit trail.
- **Mitigation**: Actions are timestamped and logged to `ActivityLog` and `SecurityAuditLog`.

### D. Information Disclosure
- **Threat**: Plaintext credential leakage via logs, errors, or search analytics.
- **Mitigation**:
  - The server only stores ciphertext.
  - Search across sensitive credential fields (passwords, card numbers, notes) is performed **strictly client-side in decrypted memory**.
  - All server-side exception handlers sanitize inputs and strip payload parameters.

### E. Denial of Service
- **Threat**: Client floods API with massive encrypted payloads or millions of items.
- **Mitigation**: Payload size restrictions (max 64KB per vault item record), rate limiting, and database pagination.

### F. Elevation of Privilege
- **Threat**: Regular user escalates to admin or accesses admin console endpoints.
- **Mitigation**: Strict role check (`session.role === 'ADMIN'`) enforced on all `/api/admin/*` routes.

---

## 3. Cryptographic Invariants
1. **Never transmit the Master Password**: The master password $P$ is never sent to the network.
2. **Distinct Salt per Vault**: Every vault profile generates a fresh 16-byte cryptographically secure random salt.
3. **Unique Nonces (IV)**: Every encryption operation uses a fresh 12-byte random IV (`crypto.getRandomValues`).
4. **No Reusable Verifiers as Keys**: The authentication hash used for sign-in is cryptographically distinct from the encryption key hierarchy.
