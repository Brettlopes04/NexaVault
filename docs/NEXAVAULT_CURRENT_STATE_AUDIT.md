# NexaVault Current State Audit

**Audit Date**: October 28, 2026  
**Auditor**: Principal Software Architect & Application Security Engineer  
**Target Repository**: `nexavault`  
**Deployment Reference**: `https://agricultural-moms-companion-praise.trycloudflare.com`

---

## 1. Executive Summary

NexaVault is an active, production-ready personal cloud storage application built on Next.js 16 (App Router), React 19, TypeScript 5, Tailwind CSS v4, and Prisma ORM 5.22.0. The application currently functions as a unified cloud drive and photo library with content-addressable SHA-256 file deduplication, EXIF extraction, WebP thumbnail generation, and secure file sharing.

This audit evaluates the current architecture to prepare for the seamless, zero-knowledge integration of **SecureVault** (passwords, payment cards, identities, secure notes, TOTP authenticators, and developer secrets) without disturbing existing files, user accounts, or routes.

---

## 2. Technical Stack & Component Audit

| Layer | Current Technology | Status & Observations |
| :--- | :--- | :--- |
| **Frontend Framework** | Next.js 16.2.12 (App Router) + React 19.2.4 | Modern React 19 client/server component separation (`page.tsx` server wrapper, `ClientHome.tsx` client controller). |
| **Styling & Icons** | Tailwind CSS v4 + Lucide React | Modern dark aesthetic (`bg-slate-950`), custom scrollbars, responsive layouts. |
| **Database & ORM** | Prisma 5.22.0 + SQLite (`dev.db`) | Schema supports SQLite for zero-dependency local/cloud operation; fully portable to PostgreSQL. |
| **Storage Abstraction** | `StorageProvider` Interface | Supports `LocalStorageProvider` (`./uploads`) and `S3StorageProvider` (AWS S3, MinIO, R2, B2). |
| **Authentication** | JWT (`jose` v6) + `bcryptjs` v3 | HTTP-only session cookies (`nexavault_token`), 12-round bcrypt salt, session verification in server components. |
| **Media Processing** | `sharp` v0.35 + `exifr` v7.1 | Generates 300px WebP thumbnails and 1280px previews; extracts camera EXIF & GPS coordinates. |
| **Deduplication** | Content-Addressable SHA-256 | `PhysicalObject` table tracks cryptographic hashes; files share physical objects safely via `refCount`. |

---

## 3. Data Model Inspection

The existing Prisma schema (`prisma/schema.prisma`) contains 12 normalized models:
1. `User` (id, email, passwordHash, role, usedStorageBytes, storageQuotaBytes)
2. `Folder` (parent/child hierarchy, breadcrumbs, soft-delete)
3. `PhysicalObject` (contentHash, storageKey, provider, size, refCount)
4. `FileItem` (logical file link, mimeType, extension, photo/video flags, favorites)
5. `FileVersion` (version history snapshot)
6. `PhotoMetadata` (EXIF details, camera model, ISO, dimensions, GPS lat/lng)
7. `Album` & `AlbumItem` (virtual photo collections)
8. `ShareLink` (128-bit random tokens, optional password hash, expiration dates)
9. `ActivityLog` (action audit trail)
10. `TrashRecord` (soft-delete retention and scheduled 30-day purge)
11. `UploadSession` (chunked multipart tracking)

Existing live data in `dev.db`:
- 1 User (`admin@nexavault.local`) with 10 TB storage quota.
- 1 Physical file object stored in `./uploads/objects/2d/9c/...`.

---

## 4. Feature Maturity Matrix

| Feature | Implementation Status | Integration Action |
| :--- | :--- | :--- |
| **Authentication & Sessions** | **Complete** | Reuse `User` model; add SecureVault master key verification & vault lock states. |
| **Drive File Explorer** | **Complete** | Preserve intact; allow linking file attachments to SecureVault items. |
| **Photo Timeline & Viewer** | **Complete** | Preserve intact; remains fully accessible alongside SecureVault. |
| **Content Deduplication** | **Complete** | Preserve intact for document/photo storage. |
| **Sharing & Permissions** | **Complete** | Maintain existing public file sharing; design cryptographic envelopes for vault sharing. |
| **Trash & Purge Retention** | **Complete** | Extend trash concept to SecureVault records (soft delete & restore). |
| **SecureVault (Vaults & Items)** | **Missing** | To be built: Zero-knowledge AES-256-GCM client encryption, models, APIs, and UI. |
| **TOTP RFC 6238 Authenticator** | **Missing** | To be built: Standards-compliant TOTP engine with live rotating countdown codes. |
| **Password Generator & Health** | **Missing** | To be built: Cryptographically secure generator & local password health audit. |

---

## 5. Security & Risk Analysis of Current Architecture

1. **Authentication Verifier Separation**:
   NexaVault uses `passwordHash` for account login. To maintain a true Zero-Knowledge model, the user's **Master Password** for SecureVault must NOT be stored anywhere on the server or derived identically to the login password. A separate key derivation path using Web Crypto (PBKDF2/Argon2id + client salt) must be employed.
2. **Backward Compatibility**:
   Existing users should have the option to set up their SecureVault master password or use a derived vault key upon first accessing the SecureVault tab, ensuring zero disruption to existing file drive functionality.
3. **Database Schema Additions**:
   All new SecureVault tables must be strictly additive with foreign keys referencing `User.id` on delete cascade. Existing tables will not have any column dropped or altered destructively.
