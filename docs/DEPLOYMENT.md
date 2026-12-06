# NEXAVAULT — Production Deployment Guide

## 1. Prerequisites
- Docker & Docker Compose
- Node.js 20+
- PostgreSQL database
- S3-compatible Object Storage (AWS S3, MinIO, Cloudflare R2, Backblaze B2)

## 2. Docker Deployment Steps

1. Copy `.env.example` to `.env` and fill in credentials:
```bash
cp .env.example .env
```

2. Start background services (PostgreSQL, Redis, MinIO):
```bash
docker-compose up -d
```

3. Run database migrations:
```bash
npx prisma db push
```

4. Build production application:
```bash
npm run build
npm run start
```
