const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const https = require('https');
const http = require('http');

const CLOUDFLARED_PATH = path.join(__dirname, 'cloudflared.exe');
const URL_FILE = path.join(__dirname, 'current_tunnel_url.txt');
const LOG_FILE = path.join(__dirname, 'tunnel_supervisor.log');
const SHORTCUT_FILE = path.join(__dirname, 'NexaVault_Live.url');
const LAUNCHER_FILE = path.join(__dirname, 'LAUNCH_NEXAVAULT.html');

function log(msg) {
  const line = `[${new Date().toISOString()}] ${msg}\n`;
  process.stdout.write(line);
  try {
    fs.appendFileSync(LOG_FILE, line);
  } catch {}
}

let currentUrl = null;
let childProcess = null;
let keepAliveTimer = null;
let consecutiveFailures = 0;
let isRestarting = false;

function pingUrl(url) {
  return new Promise((resolve) => {
    try {
      const client = url.startsWith('https') ? https : http;
      const req = client.get(`${url}/api/health`, { timeout: 8000 }, (res) => {
        let data = '';
        res.on('data', c => data += c);
        res.on('end', () => {
          if (res.statusCode === 200) {
            resolve(true);
          } else {
            resolve(false);
          }
        });
      });
      req.on('error', () => resolve(false));
      req.on('timeout', () => {
        req.destroy();
        resolve(false);
      });
    } catch {
      resolve(false);
    }
  });
}

async function startKeepAlive() {
  if (keepAliveTimer) clearInterval(keepAliveTimer);
  // Send health pings every 15s to keep the tunnel warm and verify health
  keepAliveTimer = setInterval(async () => {
    if (!currentUrl || isRestarting) return;
    const ok = await pingUrl(currentUrl);
    if (ok) {
      consecutiveFailures = 0;
    } else {
      consecutiveFailures++;
      log(`Keep-alive ping failed (${consecutiveFailures}/4) for ${currentUrl}`);
      if (consecutiveFailures >= 4) {
        log(`Tunnel unresponsive after 4 failed pings. Triggering self-heal restart...`);
        restartTunnel('Unresponsive keep-alive pings');
      }
    }
  }, 15000);
}

function writeShortcuts(url) {
  try {
    fs.writeFileSync(URL_FILE, url, 'utf8');

    // Windows Internet Shortcut file (.url)
    const urlShortcutContent = `[InternetShortcut]\nURL=${url}\nIconIndex=0\n`;
    fs.writeFileSync(SHORTCUT_FILE, urlShortcutContent, 'utf8');

    // HTML Launcher file that user can double click anytime
    const launcherHtml = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Opening NexaVault...</title>
  <meta http-equiv="refresh" content="2;url=http://localhost:3005">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #0b0f19; color: #f1f5f9; display: flex; align-items: center; justify-content: center; height: 100vh; margin: 0; }
    .card { background: #111827; border: 1px solid #1f2937; border-radius: 16px; padding: 32px; max-width: 520px; text-align: center; box-shadow: 0 25px 50px -12px rgba(0,0,0,0.5); }
    h1 { color: #818cf8; margin-top: 0; font-size: 24px; }
    p { color: #94a3b8; font-size: 14px; line-height: 1.6; }
    .btn { display: inline-block; background: #4f46e5; color: #fff; text-decoration: none; padding: 12px 24px; border-radius: 10px; font-weight: 600; margin: 8px; transition: background 0.2s; }
    .btn:hover { background: #4338ca; }
    .btn-secondary { background: #1e293b; color: #cbd5e1; border: 1px solid #334155; }
    .btn-secondary:hover { background: #334155; color: #fff; }
    .badge { display: inline-block; background: #064e3b; color: #34d399; font-size: 11px; font-weight: 600; padding: 4px 10px; border-radius: 9999px; margin-bottom: 16px; }
  </style>
</head>
<body>
  <div class="card">
    <div class="badge">● NexaVault Engine Running</div>
    <h1>Launching NexaVault</h1>
    <p>Redirecting to your permanent local instance in 2 seconds...</p>
    <div style="margin-top: 24px;">
      <a class="btn" href="http://localhost:3005">Open Localhost:3005 (Permanent)</a>
      <a class="btn btn-secondary" href="${url}" target="_blank">Open Cloudflare URL</a>
    </div>
  </div>
</body>
</html>`;
    fs.writeFileSync(LAUNCHER_FILE, launcherHtml, 'utf8');
  } catch (err) {
    log(`Failed to write shortcut files: ${err.message}`);
  }
}

function startTunnel() {
  isRestarting = false;
  consecutiveFailures = 0;
  log(`Starting Cloudflare tunnel with HTTP/2 protocol via ${CLOUDFLARED_PATH}...`);

  // Use --protocol http2 instead of default quic (avoids ISP UDP stream timeouts)
  childProcess = spawn(CLOUDFLARED_PATH, ['tunnel', '--protocol', 'http2', '--url', 'http://127.0.0.1:3005'], {
    windowsHide: true,
  });

  childProcess.stdout.on('data', handleData);
  childProcess.stderr.on('data', handleData);

  childProcess.on('exit', (code, signal) => {
    log(`cloudflared exited with code ${code}, signal ${signal}`);
    if (!isRestarting) {
      setTimeout(() => restartTunnel('Process exited'), 3000);
    }
  });

  childProcess.on('error', (err) => {
    log(`cloudflared spawn error: ${err.message}`);
    if (!isRestarting) {
      setTimeout(() => restartTunnel('Process error'), 5000);
    }
  });
}

function handleData(chunk) {
  const text = chunk.toString();
  // Check for newly assigned trycloudflare URL
  const match = text.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/i);
  if (match) {
    const newUrl = match[0];
    if (newUrl !== currentUrl) {
      currentUrl = newUrl;
      log(`>>> LIVE TUNNEL ONLINE: ${currentUrl} <<<`);
      writeShortcuts(currentUrl);
      startKeepAlive();
    }
  }

  // Detect session death / timeout
  if (
    text.includes('Unauthorized: Tunnel not found') ||
    text.includes('timeout: no recent network activity') ||
    text.includes('connection terminated')
  ) {
    log(`Detected tunnel error in stream: ${text.trim().slice(0, 120)}`);
    if (!isRestarting) {
      restartTunnel('Detected connection termination in log stream');
    }
  }
}

function restartTunnel(reason) {
  if (isRestarting) return;
  isRestarting = true;
  log(`Restarting tunnel. Reason: ${reason}`);
  if (keepAliveTimer) clearInterval(keepAliveTimer);
  if (childProcess) {
    try {
      childProcess.kill('SIGTERM');
    } catch {}
    try {
      childProcess.kill('SIGKILL');
    } catch {}
  }
  setTimeout(() => {
    startTunnel();
  }, 2000);
}

// Handle termination signals
process.on('SIGINT', () => {
  if (childProcess) childProcess.kill();
  process.exit(0);
});
process.on('SIGTERM', () => {
  if (childProcess) childProcess.kill();
  process.exit(0);
});

startTunnel();
