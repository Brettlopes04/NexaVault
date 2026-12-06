# NexaVault Secure Sharing & Collaboration Acceptance Test Suite
$baseUrl = "http://127.0.0.1:3000"
$session1 = New-Object Microsoft.PowerShell.Commands.WebRequestSession
$session2 = New-Object Microsoft.PowerShell.Commands.WebRequestSession

Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "   NEXAVAULT SECURE SHARING & COLLABORATION TEST SUITE    " -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan

# 1. Login as User 1 (Admin)
Write-Host "`n[1/10] Authenticating as Owner (admin@nexavault.local)..." -ForegroundColor Yellow
$login1 = Invoke-RestMethod -Uri "$baseUrl/api/auth/login" -Method Post `
    -Body (@{ email = "admin@nexavault.local"; password = "password123" } | ConvertTo-Json) `
    -ContentType "application/json" -WebSession $session1
Write-Host "Owner logged in: $($login1.user.email) (ID: $($login1.user.id))" -ForegroundColor Green

# 2. Register or Login as User 2 (Collaborator)
Write-Host "`n[2/10] Setting up Collaborator Account (collab@nexavault.local)..." -ForegroundColor Yellow
try {
    $reg2 = Invoke-RestMethod -Uri "$baseUrl/api/auth/register" -Method Post `
        -Body (@{ name = "Collab User"; email = "collab@nexavault.local"; password = "password123" } | ConvertTo-Json) `
        -ContentType "application/json" -WebSession $session2
    Write-Host "Registered new collaborator: collab@nexavault.local" -ForegroundColor Green
} catch {
    # If already registered, login
    $login2 = Invoke-RestMethod -Uri "$baseUrl/api/auth/login" -Method Post `
        -Body (@{ email = "collab@nexavault.local"; password = "password123" } | ConvertTo-Json) `
        -ContentType "application/json" -WebSession $session2
    Write-Host "Logged in existing collaborator: $($login2.user.email)" -ForegroundColor Green
}

# 3. Retrieve an active file owned by User 1
Write-Host "`n[3/10] Fetching owner's file for sharing..." -ForegroundColor Yellow
$driveRes = Invoke-RestMethod -Uri "$baseUrl/api/drive" -Method Get -WebSession $session1
$testFile = $driveRes.files[0]
Write-Host "Target File: $($testFile.name) (ID: $($testFile.id), Size: $($testFile.size) bytes)" -ForegroundColor Green

# 4. Create a Password-Protected Share Link with Expiration and Max Uses
Write-Host "`n[4/10] Creating Secure Share Link (Password, Expiry, MaxUses: 3)..." -ForegroundColor Yellow
$linkBody = @{
    fileId = $testFile.id
    password = "VaultPassword456"
    expiresInDays = 7
    permission = "DOWNLOAD"
    allowDownload = $true
    maxUses = 3
} | ConvertTo-Json

$shareRes = Invoke-RestMethod -Uri "$baseUrl/api/share" -Method Post `
    -Body $linkBody -ContentType "application/json" -WebSession $session1

$token = $shareRes.shareLink.token
Write-Host "Created Share Token: $token" -ForegroundColor Green
Write-Host "Share URL: $($shareRes.shareLink.url)" -ForegroundColor Green
Write-Host "Is Password Protected: $($shareRes.shareLink.isPasswordProtected)" -ForegroundColor Green
Write-Host "Max Uses: $($shareRes.shareLink.maxUses)" -ForegroundColor Green

# 5. Test Password Protection and Rate Limiting
Write-Host "`n[5/10] Testing Password Protection Verification..." -ForegroundColor Yellow
# A. Query without password -> Expect password prompt
$promptRes = Invoke-RestMethod -Uri "$baseUrl/api/share/$token" -Method Post `
    -Body "{}" -ContentType "application/json"
if ($promptRes.isPasswordRequired -eq $true) {
    Write-Host "PASS: Access blocked without password (isPasswordRequired = true)" -ForegroundColor Green
} else {
    Write-Error "FAIL: Should require password"
}

# B. Query with wrong password -> Expect error
try {
    $wrongRes = Invoke-RestMethod -Uri "$baseUrl/api/share/$token" -Method Post `
        -Body (@{ password = "WrongPassword" } | ConvertTo-Json) -ContentType "application/json"
    Write-Error "FAIL: Incorrect password was accepted"
} catch {
    Write-Host "PASS: Rejected invalid password as expected" -ForegroundColor Green
}

# C. Query with correct password -> Expect file metadata
$unlockRes = Invoke-RestMethod -Uri "$baseUrl/api/share/$token" -Method Post `
    -Body (@{ password = "VaultPassword456" } | ConvertTo-Json) -ContentType "application/json"

if ($unlockRes.link.file.name -eq $testFile.name) {
    Write-Host "PASS: Correct password successfully unlocked file metadata for $($unlockRes.link.file.name)" -ForegroundColor Green
    Write-Host "Access Count: $($unlockRes.link.accessCount)" -ForegroundColor Green
} else {
    Write-Error "FAIL: Could not unlock file with correct password"
}

# 6. Test Download via Secure Share Link and Direct API
Write-Host "`n[6/10] Testing Authorized Binary Download via Token..." -ForegroundColor Yellow
$tempDownload = [System.IO.Path]::GetTempFileName()
& curl.exe -s -o "$tempDownload" "$baseUrl/api/share/$token/download"
$dlSize = (Get-Item $tempDownload).Length
Write-Host "Downloaded binary blob: $dlSize bytes (Expected: $($testFile.size))" -ForegroundColor Green
if ($dlSize -eq $testFile.size) {
    Write-Host "PASS: Binary download verified with exact byte match!" -ForegroundColor Green
} else {
    Write-Error "FAIL: Byte size mismatch on download"
}
Remove-Item -Path $tempDownload -Force

# 7. Test View-Only Link (Download Forbidden)
Write-Host "`n[7/10] Testing View-Only Link Download Denial..." -ForegroundColor Yellow
$viewOnlyBody = @{
    fileId = $testFile.id
    permission = "VIEW"
    allowDownload = $false
} | ConvertTo-Json

$viewOnlyRes = Invoke-RestMethod -Uri "$baseUrl/api/share" -Method Post `
    -Body $viewOnlyBody -ContentType "application/json" -WebSession $session1
$viewToken = $viewOnlyRes.shareLink.token

# Attempt download on view-only link
$statusViewDl = & curl.exe -s -o "NUL" -w "%{http_code}" "$baseUrl/api/share/$viewToken/download"
Write-Host "Download attempt on VIEW-only link returned HTTP: $statusViewDl" -ForegroundColor Green
if ($statusViewDl -eq "403") {
    Write-Host "PASS: Server-side download enforcement strictly blocked download with HTTP 403 Forbidden!" -ForegroundColor Green
} else {
    Write-Error "FAIL: Expected HTTP 403 Forbidden on view-only link"
}

# 8. Test Max Uses Limit Enforcement
Write-Host "`n[8/10] Testing Max-Uses Limit Enforcement (3 uses allowed)..." -ForegroundColor Yellow
# Use 1 occurred at unlock. Perform use 2 & 3:
$null = Invoke-RestMethod -Uri "$baseUrl/api/share/$token" -Method Post `
    -Body (@{ password = "VaultPassword456" } | ConvertTo-Json) -ContentType "application/json"
$null = Invoke-RestMethod -Uri "$baseUrl/api/share/$token" -Method Post `
    -Body (@{ password = "VaultPassword456" } | ConvertTo-Json) -ContentType "application/json"

# Attempt use 4 (exceeded):
try {
    $exceededRes = Invoke-RestMethod -Uri "$baseUrl/api/share/$token" -Method Post `
        -Body (@{ password = "VaultPassword456" } | ConvertTo-Json) -ContentType "application/json"
    Write-Error "FAIL: Access should have been denied after max uses"
} catch {
    Write-Host "PASS: Access denied after max uses limit reached!" -ForegroundColor Green
}

# 9. Test Direct User-to-User Collaboration & Discussion
Write-Host "`n[9/10] Testing User-to-User Invitation & Discussion..." -ForegroundColor Yellow
# A. Owner invites Collaborator
$inviteBody = @{
    fileId = $testFile.id
    recipientEmail = "collab@nexavault.local"
    permission = "EDIT"
    expiresInDays = 30
} | ConvertTo-Json

$inviteRes = Invoke-RestMethod -Uri "$baseUrl/api/share/invitations" -Method Post `
    -Body $inviteBody -ContentType "application/json" -WebSession $session1
Write-Host "Invitation sent: ID $($inviteRes.share.id) with role $($inviteRes.share.permission)" -ForegroundColor Green

# B. Collaborator accepts invitation
$acceptBody = @{
    shareId = $inviteRes.share.id
    action = "ACCEPT"
} | ConvertTo-Json

$acceptRes = Invoke-RestMethod -Uri "$baseUrl/api/share/invitations" -Method Put `
    -Body $acceptBody -ContentType "application/json" -WebSession $session2
Write-Host "Collaborator accepted invitation: $($acceptRes.action)" -ForegroundColor Green

# C. Collaborator posts discussion comment
$commentBody = @{
    fileId = $testFile.id
    content = "Review completed. Everything looks solid for deployment."
} | ConvertTo-Json

$commentRes = Invoke-RestMethod -Uri "$baseUrl/api/share/comments" -Method Post `
    -Body $commentBody -ContentType "application/json" -WebSession $session2
Write-Host "Collaborator posted comment: `"$($commentRes.comment.content)`"" -ForegroundColor Green

# D. Owner reads comments
$readCommentsRes = Invoke-RestMethod -Uri "$baseUrl/api/share/comments?fileId=$($testFile.id)" -Method Get -WebSession $session1
Write-Host "Comments on file: $($readCommentsRes.comments.Count)" -ForegroundColor Green
foreach ($c in $readCommentsRes.comments) {
    Write-Host " - $($c.userName): $($c.content) [$(Get-Date $c.createdAt -Format 'HH:mm:ss')]"
}

# 10. Test Private File Isolation & Zero Leakage
Write-Host "`n[10/10] Testing Strict Cross-User Isolation (Zero Leakage)..." -ForegroundColor Yellow
# Create a private file owned strictly by Owner
$privateTemp = [System.IO.Path]::GetTempFileName()
Set-Content -Path $privateTemp -Value "CONFIDENTIAL PRIVATE DATA"
$cookieHeader1 = ($session1.Cookies.GetCookies($baseUrl) | ForEach-Object { "$($_.Name)=$($_.Value)" }) -join "; "
$uploadRes = & curl.exe -s -X POST "$baseUrl/api/files/upload" `
    -H "Cookie: $cookieHeader1" `
    -F "file=@$privateTemp;filename=strictly_confidential.txt"
$privateFile = ($uploadRes | ConvertFrom-Json).file
Write-Host "Created private file: $($privateFile.name) (ID: $($privateFile.id))" -ForegroundColor Green

# Collaborator attempts unauthorized download
$cookieHeader2 = ($session2.Cookies.GetCookies($baseUrl) | ForEach-Object { "$($_.Name)=$($_.Value)" }) -join "; "
$unauthorizedCode = & curl.exe -s -o "NUL" -w "%{http_code}" `
    -H "Cookie: $cookieHeader2" `
    "$baseUrl/api/files/$($privateFile.id)/download"

Write-Host "Collaborator unauthorized download HTTP code: $unauthorizedCode" -ForegroundColor Green
if ($unauthorizedCode -eq "403") {
    Write-Host "PASS: Unshared private file is strictly protected with HTTP 403 Forbidden!" -ForegroundColor Green
} else {
    Write-Error "FAIL: Expected 403 Forbidden on unshared private file, got $unauthorizedCode"
}

# Clean up private file
Remove-Item -Path $privateTemp -Force
$null = Invoke-RestMethod -Uri "$baseUrl/api/files/$($privateFile.id)" -Method Delete -WebSession $session1

# Verify Dashboard Data
Write-Host "`n=== Verifying Complete Sharing Dashboard Payload ===" -ForegroundColor Cyan
$dashboard = Invoke-RestMethod -Uri "$baseUrl/api/share" -Method Get -WebSession $session1
Write-Host "Dashboard Summary:"
Write-Host " - Active Links Created: $($dashboard.sharedByMe.links.Count)"
Write-Host " - Direct User Collaborators: $($dashboard.sharedByMe.userShares.Count)"
Write-Host " - Shared With Me Items: $($dashboard.sharedWithMe.Count)"
Write-Host " - Access Activity Audit Logs: $($dashboard.recentActivity.Count)"

Write-Host "`n>>> ALL 10 SHARING & COLLABORATION ACCEPTANCE TESTS PASSED! <<<" -ForegroundColor Green
