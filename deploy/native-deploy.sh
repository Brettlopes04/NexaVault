#!/usr/bin/env bash
set -euo pipefail

# NexaVault Native (No-Docker) Production Deployment Script
# Usage: bash deploy/native-deploy.sh

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
cd "${APP_DIR}"

if [[ ! -f ".env" ]]; then
  echo "ERROR: .env not found in ${APP_DIR}. Copy .env.production.example to .env and fill real values."
  exit 1
fi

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

mkdir -p backups uploads prisma data logs

echo "==> [1/6] Creating pre-deploy backup..."
if [[ -f "prisma/prod.db" ]] || [[ -f "prisma/dev.db" ]]; then
  bash "${SCRIPT_DIR}/backup.sh"
else
  echo "No existing database found yet; skipping snapshot."
fi

echo "==> [2/6] Installing production & build dependencies..."
npm ci

echo "==> [3/6] Generating Prisma client & syncing database schema..."
npx prisma generate
npx prisma db push --skip-generate

echo "==> [4/6] Building Next.js standalone bundle..."
npm run build
rm -rf .next/standalone/.next/static .next/standalone/public
mkdir -p .next/standalone/.next
cp -r .next/static .next/standalone/.next/static
cp -r public .next/standalone/public

echo "==> [5/6] Starting/reloading NexaVault via PM2..."
pm2 startOrReload "${APP_DIR}/ecosystem.config.cjs" --update-env
pm2 save

echo "==> [6/6] Configuring native Caddy reverse proxy..."
if command -v caddy >/dev/null 2>&1; then
  sed -e "s|{\$DOMAIN}|${DOMAIN}|g" -e "s|{\$ACME_EMAIL}|${ACME_EMAIL}|g" \
    "${SCRIPT_DIR}/native-Caddyfile" | sudo tee /etc/caddy/Caddyfile >/dev/null
  sudo caddy validate --config /etc/caddy/Caddyfile
  sudo systemctl reload caddy
fi

echo "==> Verifying http://127.0.0.1:3005/api/health..."
for i in $(seq 1 15); do
  if node -e "fetch('http://127.0.0.1:3005/api/health').then((r)=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))" >/dev/null 2>&1; then
    echo "SUCCESS: NexaVault is running natively via PM2 + Caddy at https://${DOMAIN}"
    exit 0
  fi
  sleep 2
done

echo "ERROR: Healthcheck failed. Inspect 'pm2 logs nexavault'."
exit 1
