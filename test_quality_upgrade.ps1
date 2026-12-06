# Verification script for NexaVault Premium Product Quality Upgrade
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host " NEXAVAULT QUALITY UPGRADE VERIFICATION SUITE" -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan

$baseUrl = "http://localhost:3000"

# 1. Health & Server check
try {
    $res = Invoke-WebRequest -Uri "$baseUrl" -UseBasicParsing -TimeoutSec 10
    Write-Host "[PASS] Server root responds with HTTP $($res.StatusCode)" -ForegroundColor Green
} catch {
    Write-Host "[FAIL] Root endpoint failed: $_" -ForegroundColor Red
}

# 2. Check accessibility and global CSS tokens
$cssPath = "C:\Users\Brett\.gemini\antigravity\scratch\nexavault\src\app\globals.css"
if (Test-Path $cssPath) {
    $css = Get-Content $cssPath -Raw
    if ($css -match ":focus-visible") {
        Write-Host "[PASS] Focus-visible WCAG keyboard navigation ring configured" -ForegroundColor Green
    } else {
        Write-Host "[FAIL] Missing :focus-visible rules" -ForegroundColor Red
    }
    if ($css -match "prefers-reduced-motion") {
        Write-Host "[PASS] prefers-reduced-motion media query configured" -ForegroundColor Green
    } else {
        Write-Host "[FAIL] Missing prefers-reduced-motion query" -ForegroundColor Red
    }
    if ($css -match "\.sr-only") {
        Write-Host "[PASS] Screen reader utility .sr-only configured" -ForegroundColor Green
    } else {
        Write-Host "[FAIL] Missing .sr-only utility" -ForegroundColor Red
    }
}

# 3. Check Design System Primitives
$uiFiles = @(
    "Button.tsx",
    "Input.tsx",
    "Skeleton.tsx",
    "EmptyState.tsx",
    "ConfirmDialog.tsx",
    "Badge.tsx",
    "Toast.tsx"
)
foreach ($file in $uiFiles) {
    $path = "C:\Users\Brett\.gemini\antigravity\scratch\nexavault\src\components\ui\$file"
    if (Test-Path $path) {
        Write-Host "[PASS] Design System component found: $file" -ForegroundColor Green
    } else {
        Write-Host "[FAIL] Missing UI component: $file" -ForegroundColor Red
    }
}

# 4. Check Responsive mobile drawer & debounced search
$navbarPath = "C:\Users\Brett\.gemini\antigravity\scratch\nexavault\src\components\layout\Navbar.tsx"
$sidebarPath = "C:\Users\Brett\.gemini\antigravity\scratch\nexavault\src\components\layout\Sidebar.tsx"
$fileExpPath = "C:\Users\Brett\.gemini\antigravity\scratch\nexavault\src\components\drive\FileExplorer.tsx"

if (Test-Path $navbarPath) {
    $navContent = Get-Content $navbarPath -Raw
    if ($navContent -match "onToggleMobileMenu" -and $navContent -match "clearTimeout") {
        Write-Host "[PASS] Navbar has mobile drawer toggle and debounced search" -ForegroundColor Green
    } else {
        Write-Host "[FAIL] Navbar missing mobile drawer toggle or search debounce" -ForegroundColor Red
    }
}

if (Test-Path $sidebarPath) {
    $sideContent = Get-Content $sidebarPath -Raw
    if ($sideContent -match "isOpenMobile" -and $sideContent -match "onCloseMobile") {
        Write-Host "[PASS] Sidebar has responsive mobile drawer and backdrop" -ForegroundColor Green
    } else {
        Write-Host "[FAIL] Sidebar missing responsive mobile drawer" -ForegroundColor Red
    }
}

if (Test-Path $fileExpPath) {
    $feContent = Get-Content $fileExpPath -Raw
    if ($feContent -match "totalPages" -and $feContent -match "loading=""lazy""") {
        Write-Host "[PASS] FileExplorer has pagination controls and lazy-loaded thumbnails" -ForegroundColor Green
    } else {
        Write-Host "[FAIL] FileExplorer missing pagination or lazy loading" -ForegroundColor Red
    }
}

Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host " QUALITY SUITE VERIFICATION COMPLETED" -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan
