#!/usr/bin/env bash
set -euo pipefail

# NexaVault Production Deployment Script
# Usage: bash deploy/deploy.sh

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
cd "${APP_DIR}"

if [[ ! -f ".env" ]]; then
  echo "ERROR: .env not found in ${APP_DIR}. Copy .env.production.example to .env and fill real values."
  exit 1
fi

# Validate required variables without printing secrets
set -a
# shellcheck disable=SC1091
source .env
set +a

for var in DOMAIN ACME_EMAIL JWT_SECRET NEXTAUTH_URL NEXT_PUBLIC_APP_URL; do
  if [[ -z "${!var:-}" ]] || [[ "${!var}" == CHANGE_ME* ]]; then
    echo "ERROR: ${var} is missing or still set to a placeholder in .env."
    exit 1
  fi
done

echo "==> [1/5] Creating pre-deploy backup..."
mkdir -p backups uploads prisma data
if [[ -f "prisma/prod.db" ]] || [[ -f "prisma/dev.db" ]]; then
  bash "${SCRIPT_DIR}/backup.sh"
else
  echo "No existing database file found yet; skipping pre-deploy snapshot."
fi

echo "==> [2/5] Building NexaVault production image..."
docker compose build app

echo "==> [3/5] Starting NexaVault services..."
docker compose up -d

echo "==> [4/5] Applying Prisma schema..."
docker compose exec -T app npx prisma db push --skip-generate

echo "==> [5/5] Verifying application health..."
for i in $(seq 1 15); do
  if docker compose exec -T app node -e "fetch('http://127.0.0.1:3005/api/health').then((r)=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))" >/dev/null 2>&1; then
    echo "SUCCESS: NexaVault is healthy and live at https://${DOMAIN}"
    exit 0
  fi
  echo "Waiting for app healthcheck (${i}/15)..."
  sleep 2
done

echo "ERROR: NexaVault failed healthcheck after deployment. Check 'docker compose logs app'."
exit 1
