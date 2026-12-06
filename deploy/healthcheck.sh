#!/usr/bin/env bash
set -euo pipefail

# NexaVault Production Healthcheck Script
# Usage: bash deploy/healthcheck.sh

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
cd "${APP_DIR}"

echo "=== NexaVault Health Check ($(date -u +%Y-%m-%dT%H:%M:%SZ)) ==="

if ! docker compose ps --status running | grep -q "nexavault-app"; then
  echo "CRITICAL: nexavault-app container is not running!"
  exit 1
fi

HEALTH_JSON="$(docker compose exec -T app node -e "fetch('http://127.0.0.1:3005/api/health').then(async r=>{const t=await r.text();if(!r.ok){console.error(t);process.exit(1)}console.log(t)}).catch(e=>{console.error(e);process.exit(1)})")"
echo "App Health: ${HEALTH_JSON}"

DISK_PCT="$(df -P "${APP_DIR}" | awk 'NR==2 {gsub("%","",$5); print $5}')"
echo "Disk Usage: ${DISK_PCT}%"
if [[ "${DISK_PCT}" -ge 90 ]]; then
  echo "WARNING: Disk usage is above 90% (${DISK_PCT}%)."
fi

echo "OK: All checks passed."
