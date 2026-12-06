#!/usr/bin/env bash
set -euo pipefail

# NexaVault Native (No-Docker) Healthcheck Script
# Usage: bash deploy/native-healthcheck.sh

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
cd "${APP_DIR}"

echo "=== NexaVault Native Health Check ($(date -u +%Y-%m-%dT%H:%M:%SZ)) ==="

if ! pm2 pid nexavault | grep -Eq '^[0-9]+$'; then
  echo "CRITICAL: PM2 process 'nexavault' is not running!"
  exit 1
fi

HEALTH_JSON="$(node -e "fetch('http://127.0.0.1:3005/api/health').then(async r=>{const t=await r.text();if(!r.ok){console.error(t);process.exit(1)}console.log(t)}).catch(e=>{console.error(e);process.exit(1)})")"
echo "App Health: ${HEALTH_JSON}"

if command -v systemctl >/dev/null 2>&1; then
  systemctl is-active --quiet caddy || { echo "CRITICAL: Caddy service is not active!"; exit 1; }
  echo "Caddy Service: active"
fi

DISK_PCT="$(df -P "${APP_DIR}" | awk 'NR==2 {gsub("%","",$5); print $5}')"
echo "Disk Usage: ${DISK_PCT}%"
if [[ "${DISK_PCT}" -ge 90 ]]; then
  echo "WARNING: Disk usage is above 90% (${DISK_PCT}%)."
fi

echo "OK: All native checks passed."
