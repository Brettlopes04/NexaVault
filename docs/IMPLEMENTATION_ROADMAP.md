# SecureVault Implementation Roadmap

---

## Phase Overview

```
+-----------------------------------------------------------------------------------+
| Phase 0: Audit & Architecture Documentation                            [COMPLETE] |
| Phase 1: Cryptography Engine (Web Crypto, AES-256-GCM, PBKDF2, TOTP)   [NEXT]     |
| Phase 2: Additive Prisma Schema & Database Synchronization             [PLANNED]  |
| Phase 3: Backend REST APIs for SecureVault & Audit Logging             [PLANNED]  |
| Phase 4: Core SecureVault UI (Lock, Setup, Generator, Items Explorer)  [PLANNED]  |
| Phase 5: Functional Modules (Passwords, Cards, Notes, IDs, Secrets)    [PLANNED]  |
| Phase 6: Standards-Compliant RFC 6238 TOTP Authenticator Engine        [PLANNED]  |
| Phase 7: Unified Search, Security Center & NexaVault File Linkage      [PLANNED]  |
| Phase 8: Automated Cryptographic & Integration Tests                   [PLANNED]  |
| Phase 9: Production Build & Live Staging Deployment Verification       [PLANNED]  |
+-----------------------------------------------------------------------------------+
```

---

## Detailed Milestones

### Phase 1: Cryptographic Engine (`src/lib/crypto/vaultCrypto.ts`)
- Implement `deriveMasterKey(password, salt)`.
- Implement `generateVaultKey()`, `wrapKey(vaultKey, masterKey)`, `unwrapKey(wrappedKey, masterKey)`.
- Implement `encryptPayload(data, vaultKey)` and `decryptPayload(ciphertext, iv, vaultKey)`.
- Implement cryptographically secure Password Generator with entropy calculation.
- Implement RFC 6238 TOTP generator with Base32 decoding and dynamic 30s step.

### Phase 2: Additive Database Expansion
- Take backup of `prisma/dev.db`.
- Add `VaultProfile`, `VaultFolder`, `VaultItem`, `VaultItemVersion`, `SecurityAuditLog` models to `prisma/schema.prisma`.
- Run `npx prisma db push` and `npx prisma generate`.
- Verify existing files and users remain intact.

### Phase 3: Backend REST APIs
- `/api/vault/profile` (GET profile, POST initialize vault, POST change master password).
- `/api/vault/items` (GET list, POST create, PUT update, DELETE soft-delete, POST restore).
- `/api/vault/items/[id]` (GET single encrypted item).
- `/api/vault/security/audit` (POST log event, GET recent events).

### Phase 4 & 5: Unified UI & Functional Modules
- Add SecureVault navigation to `Sidebar.tsx`:
  - Passwords
  - Payment Cards
  - Identities
  - Secure Notes
  - Authenticator
  - Developer Secrets
  - Security Center
- Build Vault Unlock & Setup Wizard modals.
- Build item creation & detail drawers with masked inputs and clipboard copy controls.

### Phase 6 & 7: Authenticator, Security Center & File Linking
- Live countdown TOTP display with copy-to-clipboard.
- Security Center calculating password health (weak, reused, old).
- Link SecureVault entries directly to existing NexaVault files.

### Phase 8 & 9: Verification, Tests & Build
- Run automated unit tests for key derivation, AES-256-GCM roundtrips, and TOTP test vectors.
- Verify existing Drive and Photos capabilities still function flawlessly.
- Run `npm run build` and update deployment.
