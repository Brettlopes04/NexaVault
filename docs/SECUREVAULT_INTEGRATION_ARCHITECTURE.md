# SecureVault Integration Architecture

**Document Version**: 1.0  
**Status**: Approved Architecture  
**Target Application**: NexaVault

---

## 1. Architectural Philosophy: Zero-Knowledge by Design

SecureVault is integrated into NexaVault as a **Zero-Knowledge** subsystem. All confidential item payloads—including passwords, payment cards, identity details, secure notes, developer secrets, and TOTP seeds—are **encrypted and decrypted strictly within the client browser** using the Web Cryptography API (`window.crypto.subtle`).

The NexaVault server and database store **only encrypted ciphertexts, initialization vectors (IV), salts, and non-sensitive indexing metadata** (e.g., category, favorite flag, timestamps, item IDs). The server never receives, logs, or has access to plaintext secrets or the user's master encryption key.

```
+-----------------------------------------------------------------------------------+
| CLIENT BROWSER (Trusted Execution Realm)                                          |
|                                                                                   |
|  Master Password ---> PBKDF2-SHA256 (100,000 iter + Salt) ---> Derived Master Key |
|                                                                    |              |
|                                     Unwraps (AES-KW or AES-GCM)    v              |
|                                      [ Encrypted Vault Key ] ---> [ Vault Key ]   |
|                                                                    |              |
|                       Encrypts / Decrypts (AES-256-GCM + IV)       v              |
|  Plaintext Item Payload <====================================> Ciphertext Payload |
+-----------------------------------------------------------------------------------+
                                        | (HTTPS / REST API)
                                        v
+-----------------------------------------------------------------------------------+
| NEXAVAULT BACKEND (Untrusted Storage Realm)                                       |
|                                                                                   |
|  • Stores Ciphertext, IV, Salt, Wrapped Vault Key                                 |
|  • Enforces Session Authentication, RBAC, Ownership, and Rate Limiting            |
|  • Performs Zero Plaintext Secret Processing                                      |
+-----------------------------------------------------------------------------------+
```

---

## 2. Cryptographic Key Hierarchy

1. **Master Password ($P$)**:
   Entered by the user when unlocking SecureVault. Never leaves the client. Never sent to `/api/auth/login` or any API endpoint.
2. **Master Key Salt ($S_M$)**:
   Cryptographically secure 16-byte random salt generated at vault initialization and stored in `VaultProfile`.
3. **Derived Master Key ($K_M$)**:
   Derived using Web Crypto `PBKDF2` with HMAC-SHA-256 (100,000 iterations) using $P$ and $S_M$.
4. **Symmetric Vault Key ($K_V$)**:
   A 256-bit cryptographically secure random key (`crypto.getRandomValues`) generated once per user vault.
5. **Wrapped Vault Key ($W_V$)**:
   $K_V$ encrypted with $K_M$ using AES-256-GCM. Stored on the server in `VaultProfile.wrappedVaultKey`.
6. **Per-Item Encryption**:
   Every item payload is serialized to JSON and encrypted using AES-256-GCM with a unique 12-byte initialization vector (IV) using $K_V$.
7. **Recovery Key ($K_R$)**:
   A 128-bit high-entropy passphrase encoded in base58/hex provided to the user during vault setup. Used to wrap an alternate copy of $K_V$ (`recoveryWrappedVaultKey`).

---

## 3. Integrated Navigation Structure

SecureVault integrates smoothly into NexaVault's existing sidebar and routing:

- **NexaVault Core**:
  - `Home` (Dashboard overview of files, recent media, and vault status)
  - `My Files` (Drive explorer with folders and document previews)
  - `Photos` (Chronological photo timeline with WebP tiles & Lightbox)
  - `Albums` (Virtual photo collections)
- **SecureVault Modules**:
  - `All Items` (Universal vault entry listing)
  - `Passwords` (Logins, web credentials, email/username)
  - `Payment Cards` (Credit/debit records, bank, masked card numbers)
  - `Identities` (Passports, driver licenses, SSN/national IDs)
  - `Secure Notes` (Markdown/text notes, secure reference snippets)
  - `Authenticator` (RFC 6238 TOTP rotating 30-second codes)
  - `Developer Secrets` (API keys, SSH keys, tokens, env configs)
- **Vault Operations**:
  - `Security Center` (Vault health audit, weak/reused password analysis)
  - `Lock Vault` (Manual instant in-memory lock)
- **System**:
  - `Shared` (NexaVault share links)
  - `Trash` (Soft-deleted files and vault items)
  - `Admin Console` (Cluster metrics, deduplication efficiency)

---

## 4. Additive Database Schema Extensions

Five new additive tables will be added to Prisma without modifying existing tables:

1. `VaultProfile`:
   Stores the user's vault initialization status, salt, wrapped vault key, recovery wrapped key, and auto-lock timeout.
2. `VaultItem`:
   Stores encrypted items (title, category, encryptedData, iv, isFavorite, linkedFileId, deletedAt).
3. `VaultFolder`:
   Allows organizing vault items into customizable categories or groups.
4. `VaultItemVersion`:
   Stores historical revisions of encrypted items.
5. `SecurityAuditLog`:
   Client-reported security events (e.g., failed unlock attempts, key rotations, vault export).

---

## 5. File Attachment Integration

A `VaultItem` can reference an existing NexaVault `FileItem` via `linkedFileId`. This allows users to associate identity documents (e.g., passport scan PDF) or software licenses with their corresponding SecureVault credential, maintaining unified digital sovereignty.
