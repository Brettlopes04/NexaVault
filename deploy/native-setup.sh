#!/usr/bin/env bash
set -euo pipefail

# NexaVault Native (No-Docker) Ubuntu / Debian Production Host Setup
# Installs Node.js 22 LTS, PM2, native Caddy 2 (HTTPS), SQLite3, UFW firewall.
# Usage: sudo bash deploy/native-setup.sh

if [[ "${EUID}" -ne 0 ]]; then
  echo "ERROR: Run as root (sudo bash deploy/native-setup.sh)."
  exit 1
fi

echo "==> [1/5] Installing base packages..."
apt-get update && apt-get upgrade -y
apt-get install -y --no-install-recommends \
  ca-certificates curl gnupg debian-keyring debian-archive-keyring \
  apt-transport-https build-essential python3 sqlite3 ufw unattended-upgrades

echo "==> [2/5] Installing Node.js 22 LTS..."
if ! command -v node >/dev/null 2>&1 || [[ "$(node -v | cut -d. -f1 | tr -d v)" -lt 20 ]]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi
echo "Node: $(node -v), npm: $(npm -v)"

echo "==> [3/5] Installing PM2 process manager..."
if ! command -v pm2 >/dev/null 2>&1; then
  npm install -g pm2
fi
pm2 --version

echo "==> [4/5] Installing native Caddy 2 (automatic Let's Encrypt HTTPS)..."
if ! command -v caddy >/dev/null 2>&1; then
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' \
    | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' \
    | tee /etc/apt/sources.list.d/caddy-stable.list >/dev/null
  apt-get update
  apt-get install -y caddy
fi
systemctl enable caddy

echo "==> [5/5] Configuring UFW firewall (22, 80, 443)..."
ufw default deny incoming
ufw default allow outgoing
ufw allow 22/tcp comment 'SSH'
ufw allow 80/tcp comment 'HTTP / ACME'
ufw allow 443/tcp comment 'HTTPS'
ufw allow 443/udp comment 'HTTP/3 QUIC'
ufw --force enable
dpkg-reconfigure -f noninteractive unattended-upgrades || true

echo "==> Native host setup complete."
echo "Next steps:"
echo "  1. Configure .env (cp .env.production.example .env && chmod 600 .env)"
echo "  2. Run: bash deploy/native-deploy.sh"
echo "  3. Enable PM2 boot startup: pm2 startup systemd"
