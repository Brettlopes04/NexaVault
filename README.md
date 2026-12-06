# NEXAVAULT — Production Personal Cloud Storage & Photos Application

NEXAVAULT combines the document organization of **Google Drive** and the timeline media experience of **Google Photos** into a single, unified personal cloud storage platform.

---

## Key Features

- **Unified Cloud Library**: Switch between Drive Files, Photo Timelines, Albums, Favorites, Shared items, and Trash.
- **Content-Addressable Storage Deduplication**: Physical files are stored by SHA-256 content hashes, saving storage space without cross-user data leaks.
- **Provider-Agnostic Storage**: Plug-and-play storage abstraction supporting AWS S3, Cloudflare R2, Backblaze B2, MinIO, or Local Disk.
- **Media Engine**: Automatic EXIF camera metadata extraction and fast WebP thumbnail generation using Sharp and exifr.
- **Resumable & Large Uploads**: Supports multipart presigned direct S3 uploads, progress tracking, and drag-and-drop folder uploads.
- **Secure File Sharing**: Cryptographically secure 128-bit share tokens with password protection, expiration policies, and download controls.
- **Universal Search**: Fast searching across file name, extension, MIME type, albums, and category filters.
- **Soft-Delete & Retention**: Trash retention system with scheduled 30-day purge and 1-click restore.
- **Admin Observability**: Built-in system metrics tracking deduplication efficiency, user counts, and cluster health.

---

## Tech Stack

- **Frontend**: Next.js 15 App Router, React 19, TypeScript, Tailwind CSS, Lucide Icons
- **Database**: PostgreSQL with Prisma ORM v5.22.0
- **Storage**: AWS SDK v3 `@aws-sdk/client-s3`, Sharp, exifr
- **Auth**: JWT Session Cookies with Jose & BcryptJS
- **Infrastructure**: Docker & Docker Compose (PostgreSQL, Redis, MinIO)

---

## Local Development Quickstart

1. Clone the repository and navigate to directory:
```bash
cd nexavault
```

2. Copy environment file:
```bash
cp .env.example .env
```

3. Launch Docker Compose stack (PostgreSQL + Redis + MinIO):
```bash
docker-compose up -d
```

4. Push Prisma Database Schema:
```bash
npx prisma db push
```

5. Start Development Server:
```bash
npm run dev
```

Visit `http://localhost:3000` to start using NEXAVAULT!

---

## Architecture Documentation

- [System Architecture](docs/ARCHITECTURE.md)
- [Storage & Deduplication](docs/STORAGE.md)
- [Security & Authorization](docs/SECURITY.md)
- [Backup & Disaster Recovery](docs/BACKUP_AND_RECOVERY.md)
- [Production Deployment](docs/DEPLOYMENT.md)
