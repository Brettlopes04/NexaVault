#!/usr/bin/env bash
set -euo pipefail

# NexaVault Verified Backup Restore Script
# Usage: bash deploy/restore.sh backups/nexavault_backup_YYYYMMDD_HHMMSS.tar.gz

if [[ $# -lt 1 ]]; then
  echo "Usage: bash deploy/restore.sh <path-to-backup.tar.gz>"
  exit 1
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
cd "${APP_DIR}"

ARCHIVE_PATH="$1"
if [[ ! -f "${ARCHIVE_PATH}" ]]; then
  echo "ERROR: Backup archive not found: ${ARCHIVE_PATH}"
  exit 1
fi

if [[ -f "${ARCHIVE_PATH}.sha256" ]]; then
  echo "==> Verifying SHA-256 checksum..."
  sha256sum -c "${ARCHIVE_PATH}.sha256"
else
  echo "WARNING: No .sha256 checksum file found alongside ${ARCHIVE_PATH}."
fi

RESTORE_STAGE="${APP_DIR}/backups/.restore_stage_$(date -u +%Y%m%d_%H%M%S)"
mkdir -p "${RESTORE_STAGE}"
cleanup() {
  rm -rf "${RESTORE_STAGE}"
}
trap cleanup EXIT

echo "==> Extracting archive..."
tar -xzf "${ARCHIVE_PATH}" -C "${RESTORE_STAGE}"

echo "==> Stopping app container before restore..."
if command -v docker >/dev/null 2>&1; then
  docker compose stop app || true
fi

if [[ -d "${RESTORE_STAGE}/prisma" ]]; then
  mkdir -p prisma
  cp -af "${RESTORE_STAGE}/prisma/." prisma/
  echo "Restored database files into prisma/."
fi

if [[ -d "${RESTORE_STAGE}/uploads" ]]; then
  mkdir -p uploads
  cp -af "${RESTORE_STAGE}/uploads/." uploads/
  echo "Restored uploaded files into uploads/."
fi

if command -v docker >/dev/null 2>&1; then
  echo "==> Restarting containers..."
  docker compose up -d
fi

echo "Restore complete."
