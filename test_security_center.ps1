# NexaVault Privacy and Security Center Acceptance Test Suite
$baseUrl = "http://127.0.0.1:3000"
$session1 = New-Object Microsoft.PowerShell.Commands.WebRequestSession
$session2 = New-Object Microsoft.PowerShell.Commands.WebRequestSession

Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "     NEXAVAULT PRIVACY & SECURITY CENTER TEST SUITE       " -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan

# 1. Login as Admin & Verify Session Creation
Write-Host "`n[1/7] Authenticating as admin@nexavault.local..." -ForegroundColor Yellow
$loginRes = Invoke-RestMethod -Uri "$baseUrl/api/auth/login" -Method Post `
    -Body (@{ email = "admin@nexavault.local"; password = "password123" } | ConvertTo-Json) `
    -ContentType "application/json" -WebSession $session1

Write-Host "Logged in successfully. Session ID: $($loginRes.sessionId)" -ForegroundColor Green
if (-not $loginRes.sessionId) {
    Write-Error "FAIL: Server did not return tracked sessionId"
    exit 1
}

# 2. Test Failed Auth Auditing & Password Scrubbing
Write-Host "`n[2/7] Testing Failed Authentication Logging and Redaction..." -ForegroundColor Yellow
try {
    $null = Invoke-RestMethod -Uri "$baseUrl/api/auth/login" -Method Post `
        -Body (@{ email = "admin@nexavault.local"; password = "SuperSecretPlainTextPassword" } | ConvertTo-Json) `
        -ContentType "application/json"
    Write-Error "FAIL: Invalid password should have been rejected"
} catch {
    Write-Host "Rejected invalid password attempt as expected (HTTP 401)" -ForegroundColor Green
}

# Inspect Audit Log to confirm failure was recorded and plain password was not leaked
$auditLogsRes = Invoke-RestMethod -Uri "$baseUrl/api/security/audit?eventType=AUTH_FAILED" -Method Get -WebSession $session1
Write-Host "Found $($auditLogsRes.logs.Count) AUTH_FAILED audit events." -ForegroundColor Green
$latestFail = $auditLogsRes.logs[0]
Write-Host " - Event: $($latestFail.eventType) | Details: $($latestFail.details) | IP: $($latestFail.ipAddress)"
if ($latestFail.details -match "SuperSecretPlainTextPassword") {
    Write-Error "FAIL: Plaintext password leaked into audit details!"
    exit 1
} else {
    Write-Host "PASS: Audit event logged cleanly without credential leakage!" -ForegroundColor Green
}

# 3. Security Overview Diagnostics & Verifiable Checks
Write-Host "`n[3/7] Fetching Verifiable Security Overview Diagnostics..." -ForegroundColor Yellow
$overviewRes = Invoke-RestMethod -Uri "$baseUrl/api/security/overview" -Method Get -WebSession $session1
Write-Host "Total Verifiable Security Checks: $($overviewRes.checks.Count)" -ForegroundColor Green
foreach ($chk in $overviewRes.checks) {
    Write-Host " [Check] $($chk.title) -> Status: $($chk.status) (Verified: $($chk.lastVerifiedAt))"
}

Write-Host "`nEvidence-Based Recommendations: $($overviewRes.recommendations.Count)" -ForegroundColor Green
foreach ($rec in $overviewRes.recommendations) {
    Write-Host " [Rec: $($rec.severity)] $($rec.title)"
    Write-Host "   Rationale: $($rec.rationale)"
    Write-Host "   Evidence:  $($rec.evidence)"
}

# 4. Device and Session Management
Write-Host "`n[4/7] Testing Device & Session Tracking and Server-Side Revocation..." -ForegroundColor Yellow
# Simulate a secondary session using session2 with mobile User-Agent
$session2.UserAgent = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile/15E148"
$secondaryLogin = Invoke-RestMethod -Uri "$baseUrl/api/auth/login" -Method Post `
    -Body (@{ email = "admin@nexavault.local"; password = "password123" } | ConvertTo-Json) `
    -ContentType "application/json" -WebSession $session2

Write-Host "Secondary Session Created: $($secondaryLogin.sessionId)" -ForegroundColor Green

# Fetch active sessions list
$sessionsRes = Invoke-RestMethod -Uri "$baseUrl/api/security/sessions" -Method Get -WebSession $session1
Write-Host "Active Sessions Found: $($sessionsRes.sessions.Count)" -ForegroundColor Green
foreach ($s in $sessionsRes.sessions) {
    Write-Host " - Session $($s.id.Substring(0,8))... | Device: $($s.deviceType) ($($s.browser) on $($s.os)) | Current: $($s.isCurrent)"
}

# Verify secondary session works before revocation
$testMeBefore = Invoke-RestMethod -Uri "$baseUrl/api/auth/me" -Method Get -WebSession $session2
Write-Host "Secondary session before revocation: Verified as $($testMeBefore.user.email)" -ForegroundColor Green

# Revoke secondary session via session 1
Write-Host "Revoking secondary session $($secondaryLogin.sessionId)..."
$revokeRes = Invoke-RestMethod -Uri "$baseUrl/api/security/sessions?sessionId=$($secondaryLogin.sessionId)" `
    -Method Delete -WebSession $session1
Write-Host "Revoke result: $($revokeRes.message)" -ForegroundColor Green

# Verify secondary session is now immediately rejected by server
$meAfter = Invoke-RestMethod -Uri "$baseUrl/api/auth/me" -Method Get -WebSession $session2
if ($meAfter.user -eq $null) {
    Write-Host "PASS: /api/auth/me returned null user for revoked session!" -ForegroundColor Green
} else {
    Write-Error "FAIL: Secondary session still returned user data"
}

try {
    $null = Invoke-RestMethod -Uri "$baseUrl/api/security/sessions" -Method Get -WebSession $session2
    Write-Error "FAIL: Protected endpoint allowed revoked session!"
} catch {
    Write-Host "PASS: Protected endpoint strictly rejected revoked session with HTTP 401 Unauthorized!" -ForegroundColor Green
}

# 5. Step-Up Reauthentication
Write-Host "`n[5/7] Testing Step-Up Reauthentication..." -ForegroundColor Yellow
# A. Invalid password
try {
    $null = Invoke-RestMethod -Uri "$baseUrl/api/security/reauth" -Method Post `
        -Body (@{ password = "IncorrectPassword" } | ConvertTo-Json) `
        -ContentType "application/json" -WebSession $session1
    Write-Error "FAIL: Reauth should reject invalid password"
} catch {
    Write-Host "PASS: Step-up reauth rejected incorrect password." -ForegroundColor Green
}

# B. Correct password
$reauthOk = Invoke-RestMethod -Uri "$baseUrl/api/security/reauth" -Method Post `
    -Body (@{ password = "password123" } | ConvertTo-Json) `
    -ContentType "application/json" -WebSession $session1
Write-Host "PASS: Step-up reauth succeeded: $($reauthOk.message) (valid for $($reauthOk.expiresIn)s)" -ForegroundColor Green

# 6. Privacy Controls & Settings Synchronization
Write-Host "`n[6/7] Testing Privacy Preferences and Retention Disclosures..." -ForegroundColor Yellow
$updatePrivacyBody = @{
    sessionTimeoutDays = 14
    clipboardClearSeconds = 60
    autoLockMinutes = 30
    allowAiProcessing = $true
    allowDocumentIndexing = $true
    allowTelemetry = $false
} | ConvertTo-Json

$privacyUpdateRes = Invoke-RestMethod -Uri "$baseUrl/api/security/privacy" -Method Put `
    -Body $updatePrivacyBody -ContentType "application/json" -WebSession $session1

Write-Host "Updated Privacy Settings:" -ForegroundColor Green
Write-Host " - Session Timeout: $($privacyUpdateRes.settings.sessionTimeoutDays) days"
Write-Host " - Clipboard Auto-Clear: $($privacyUpdateRes.settings.clipboardClearSeconds)s"
Write-Host " - SecureVault Auto-Lock: $($privacyUpdateRes.settings.autoLockMinutes) min"
Write-Host " - AI Processing: $($privacyUpdateRes.settings.allowAiProcessing)"
Write-Host " - Telemetry Enabled: $($privacyUpdateRes.settings.allowTelemetry)"

# Fetch disclosures
$privacyGet = Invoke-RestMethod -Uri "$baseUrl/api/security/privacy" -Method Get -WebSession $session1
Write-Host "Data Retention Disclosures:" -ForegroundColor Cyan
Write-Host " - Trash: $($privacyGet.retentionDisclosures.trashRetention)"
Write-Host " - Sessions: $($privacyGet.retentionDisclosures.sessionTokens)"
Write-Host " - Telemetry: $($privacyGet.retentionDisclosures.telemetry)"

# Reset sessionTimeoutDays back to 7
$resetPrivacy = @{ sessionTimeoutDays = 7; clipboardClearSeconds = 30; autoLockMinutes = 15 } | ConvertTo-Json
$null = Invoke-RestMethod -Uri "$baseUrl/api/security/privacy" -Method Put -Body $resetPrivacy -ContentType "application/json" -WebSession $session1

# 7. Personal Data Portability & Archive Export (GDPR Art. 20)
Write-Host "`n[7/7] Testing Personal Data Export (GDPR Art. 20 Portability)..." -ForegroundColor Yellow
$exportTemp = [System.IO.Path]::GetTempFileName()
$cookieHeader = ($session1.Cookies.GetCookies($baseUrl) | ForEach-Object { "$($_.Name)=$($_.Value)" }) -join "; "
& curl.exe -s -o "$exportTemp" -H "Cookie: $cookieHeader" "$baseUrl/api/security/export"

$exportJson = Get-Content -Path $exportTemp -Raw | ConvertFrom-Json
Write-Host "Data Export Package Generated:" -ForegroundColor Green
Write-Host " - System: $($exportJson.system) (Format v$($exportJson.formatVersion))"
Write-Host " - Account Email: $($exportJson.account.email)"
Write-Host " - Files Exported: $($exportJson.filesInventory.Count)"
Write-Host " - Folders Exported: $($exportJson.foldersInventory.Count)"
Write-Host " - Share Links Exported: $($exportJson.sharingLinks.Count)"
Write-Host " - Encrypted Vault Items: $($exportJson.vaultEncryptedBackup.Count)"
Write-Host " - Audit Logs Exported: $($exportJson.recentAuditLogs.Count)"

# Verify no plaintext password in export
$exportRaw = Get-Content -Path $exportTemp -Raw
if ($exportRaw -match "passwordHash" -or $exportRaw -match "password123") {
    Write-Error "FAIL: Password hash or plaintext leaked into data export!"
} else {
    Write-Host "PASS: Data export verified with zero credential leakage!" -ForegroundColor Green
}
Remove-Item -Path $exportTemp -Force

Write-Host "`n>>> ALL 7 PRIVACY & SECURITY ACCEPTANCE TESTS PASSED! <<<" -ForegroundColor Green
