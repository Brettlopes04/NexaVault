# Database Migration Plan: SecureVault Additive Schema

**Target Database**: SQLite (`prisma/dev.db`) / PostgreSQL (Production)  
**ORM Tool**: Prisma ORM v5.22.0  
**Migration Strategy**: Strict Non-Destructive Additive Schema Expansion

---

## 1. Non-Destructive Guarantee

All database changes are **purely additive**.
- **No existing tables are dropped or renamed.**
- **No existing columns are removed or altered.**
- Existing records in `User`, `Folder`, `FileItem`, `PhysicalObject`, and `ShareLink` remain 100% untouched.

---

## 2. Pre-Migration Database Backup

Before applying schema updates, execute an automated snapshot of the active database:

```bash
# Windows PowerShell Backup Procedure
Copy-Item "prisma/dev.db" "prisma/dev.db.backup_$(Get-Date -Format 'yyyyMMdd_HHmmss')"
```

---

## 3. Additive Schema Specification

The following models are added to `prisma/schema.prisma`:

```prisma
model VaultProfile {
  id                      String    @id @default(uuid())
  userId                  String    @unique
  isInitialized           Boolean   @default(false)
  salt                    String    // Base64 master key salt
  wrappedVaultKey         String    // Base64 AES-GCM encrypted vault key
  vaultKeyIv              String    // Base64 IV used for wrapping
  recoveryWrappedVaultKey String?   // Base64 recovery-key wrapped vault key
  recoveryKeyIv           String?   // Base64 IV used for recovery wrapping
  autoLockMinutes         Int       @default(15)
  createdAt               DateTime  @default(now())
  updatedAt               DateTime  @updatedAt

  user                    User      @relation(fields: [userId], references: [id], onDelete: Cascade)
}

model VaultFolder {
  id        String      @id @default(uuid())
  name      String
  userId    String
  createdAt DateTime    @default(now())
  updatedAt DateTime    @updatedAt

  user      User        @relation(fields: [userId], references: [id], onDelete: Cascade)
  items     VaultItem[]

  @@index([userId])
}

model VaultItem {
  id            String             @id @default(uuid())
  userId        String
  folderId      String?
  category      String             // "LOGIN" | "CARD" | "IDENTITY" | "NOTE" | "AUTHENTICATOR" | "SECRET"
  title         String             // Masked/plain title for listing
  encryptedData String             // Base64 ciphertext containing all secret fields
  iv            String             // Base64 12-byte IV for AES-256-GCM
  isFavorite    Boolean            @default(false)
  linkedFileId  String?            // Optional link to NexaVault FileItem
  deletedAt     DateTime?          // Soft delete for Trash support
  createdAt     DateTime           @default(now())
  updatedAt     DateTime           @updatedAt

  user          User               @relation(fields: [userId], references: [id], onDelete: Cascade)
  folder        VaultFolder?       @relation(fields: [folderId], references: [id], onDelete: SetNull)
  linkedFile    FileItem?          @relation(fields: [linkedFileId], references: [id], onDelete: SetNull)
  versions      VaultItemVersion[]

  @@index([userId, category])
  @@index([userId, isFavorite])
  @@index([deletedAt])
}

model VaultItemVersion {
  id            String    @id @default(uuid())
  vaultItemId   String
  encryptedData String
  iv            String
  createdAt     DateTime  @default(now())

  vaultItem     VaultItem @relation(fields: [vaultItemId], references: [id], onDelete: Cascade)

  @@index([vaultItemId])
}

model SecurityAuditLog {
  id        String   @id @default(uuid())
  userId    String
  eventType String   // "VAULT_INITIALIZED" | "ITEM_CREATED" | "ITEM_VIEWED" | "PASSWORD_COPIED" | "RECOVERY_GENERATED"
  details   String?
  ipAddress String?
  userAgent String?
  createdAt DateTime @default(now())

  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([userId, createdAt])
}
```

---

## 4. Rollback Procedure

In the event of an unexpected schema anomaly:
1. Stop the application server: `npm run stop` / kill task.
2. Restore the database file from backup:
   `Copy-Item "prisma/dev.db.backup_*" "prisma/dev.db" -Force`
3. Regenerate client: `npx prisma generate`
4. Restart the server: `npm run start`
