# NEXAVAULT — System Architecture Documentation

NEXAVAULT is a production-grade personal cloud storage and photo platform designed to merge Google Drive and Google Photos experiences.

## 1. System Topology

```mermaid
graph TD
    Client[Next.js Client] -->|Presigned Direct Upload/Download| StorageAdapter[Storage Provider Interface]
    Client -->|REST API / JSON| Server[Next.js App Server]
    Server -->|Metadata CRUD| DB[(PostgreSQL Database)]
    Server -->|Generate WebP & EXIF| SharpWorker[Media Processor]
    SharpWorker -->|Store Thumbnails & Previews| StorageAdapter
    StorageAdapter -->|S3 API| S3[AWS S3 / MinIO / R2 / B2]
    StorageAdapter -->|FS Operations| LocalDisk[Local Disk Storage]
```

## 2. Key Subsystems

- **Frontend & App Engine**: Built on Next.js 15 App Router, React 19, TypeScript, and Tailwind CSS.
- **Database Layer**: PostgreSQL managed via Prisma ORM v5.22.0. Normalizes logical user references (`FileItem`) separately from physical storage objects (`PhysicalObject`).
- **Storage Abstraction**: `StorageProvider` interface enabling zero-code provider switches (`s3`, `minio`, `r2`, `b2`, `local`).
- **Media Engine**: Sharp WebP thumbnail generator (300px tiles & 1280px previews) and `exifr` camera metadata extractor.
- **Security & Authorization**: JWT sessions in HTTP-only cookies, bcrypt password hashing, cryptographically random share tokens.
