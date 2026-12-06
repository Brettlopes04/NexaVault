#!/usr/bin/env bash
set -euo pipefail

# NexaVault Checksummed Production Backup Script
# Usage: bash deploy/backup.sh [retention_days]

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
cd "${APP_DIR}"

RETENTION_DAYS="${1:-14}"
TIMESTAMP="$(date -u +%Y%m%d_%H%M%S)"
BACKUP_DIR="${APP_DIR}/backups"
STAGE_DIR="${BACKUP_DIR}/.stage_${TIMESTAMP}"
ARCHIVE_PATH="${BACKUP_DIR}/nexavault_backup_${TIMESTAMP}.tar.gz"

mkdir -p "${BACKUP_DIR}" "${STAGE_DIR}/prisma"

cleanup() {
  rm -rf "${STAGE_DIR}"
}
trap cleanup EXIT

echo "==> Creating SQLite snapshot..."
for db_file in prisma/prod.db prisma/dev.db; do
  if [[ -f "${db_file}" ]]; then
    base_name="$(basename "${db_file}")"
    if command -v sqlite3 >/dev/null 2>&1; then
      sqlite3 "${db_file}" ".backup '${STAGE_DIR}/prisma/${base_name}'"
    else
      cp -p "${db_file}" "${STAGE_DIR}/prisma/${base_name}"
    fi
  fi
done

echo "==> Staging uploads and metadata..."
if [[ -d "uploads" ]]; then
  cp -a uploads "${STAGE_DIR}/uploads"
fi

echo "==> Packing archive ${ARCHIVE_PATH}..."
tar -czf "${ARCHIVE_PATH}" -C "${STAGE_DIR}" .
sha256sum "${ARCHIVE_PATH}" > "${ARCHIVE_PATH}.sha256"

echo "==> Pruning backups older than ${RETENTION_DAYS} days..."
find "${BACKUP_DIR}" -maxdepth 1 -name "nexavault_backup_*.tar.gz*" -mtime +"${RETENTION_DAYS}" -delete || true

echo "Backup complete: ${ARCHIVE_PATH}"
