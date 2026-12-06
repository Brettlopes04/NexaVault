# NEXAVAULT — Backup & Disaster Recovery Guide

## 1. PostgreSQL Database Backups

Run periodic automated dump of PostgreSQL:
```bash
docker exec -t nexavault-postgres pg_dump -U nexavault -d nexavault > backup_$(date +%Y%m%d_%H%M%S).sql
```

Restore database dump:
```bash
cat backup.sql | docker exec -i nexavault-postgres psql -U nexavault -d nexavault
```

## 2. Object Storage Replication

For multi-bucket replication:
- Set Primary Storage to Cloudflare R2 / AWS S3.
- Configure asynchronous cross-region replication or Backblaze B2 sync bucket.
- Verify object availability using `/api/health`.
