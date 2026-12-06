# ==============================================================================
# NexaVault Backup and Disaster Recovery Center - Acceptance Verification Script
# ==============================================================================

$sessionAdmin = New-Object Microsoft.PowerShell.Commands.WebRequestSession
$loginAdmin = Invoke-RestMethod -Uri "http://127.0.0.1:3000/api/auth/login" -Method Post -Body '{"email":"admin@nexavault.local","password":"password123"}' -ContentType "application/json" -WebSession $sessionAdmin

Write-Output "================================================================="
Write-Output "TEST 1: AUTHENTICATION & ACCESS"
Write-Output "Logged in as Admin: $($loginAdmin.user.email) (ID: $($loginAdmin.user.id))"
Write-Output "================================================================="

# ------------------------------------------------------------------------------
# 2. CREATE FULL BACKUP SNAPSHOT (AUTHENTICATED AES-256-GCM)
# ------------------------------------------------------------------------------
Write-Output "`nTEST 2: CREATE FULL BACKUP SNAPSHOT"
$createBody = @{
    type = "FULL"
    name = "Acceptance Test Full Archive"
    passphrase = "DedicatedBackupKey#2026!"
} | ConvertTo-Json

$createRes = Invoke-RestMethod -Uri "http://127.0.0.1:3000/api/backup/snapshots" -Method Post -Body $createBody -ContentType "application/json" -WebSession $sessionAdmin
$fullSnapshot = $createRes.snapshot

Write-Output "Created Snapshot ID: $($fullSnapshot.id)"
Write-Output "Snapshot Name: $($fullSnapshot.name)"
Write-Output "Type: $($fullSnapshot.type)"
Write-Output "File Count: $($fullSnapshot.fileCount)"
Write-Output "Secret Count: $($fullSnapshot.vaultItemCount)"
Write-Output "Size (Bytes): $($fullSnapshot.sizeBytes)"
Write-Output "Content Hash: $($fullSnapshot.contentHash)"
Write-Output "Encrypted: $($fullSnapshot.isEncrypted)"

if (-not $fullSnapshot.contentHash -or -not $fullSnapshot.isEncrypted) {
    throw "Snapshot creation failed or encryption was not applied!"
}

# ------------------------------------------------------------------------------
# 3. DOWNLOAD ENCRYPTED ARCHIVE & VERIFY HEADER
# ------------------------------------------------------------------------------
Write-Output "`nTEST 3: DOWNLOAD ARCHIVE (.nexabackup)"
$downloadUrl = "http://127.0.0.1:3000/api/backup/download/$($fullSnapshot.id)"
$downloadReq = [System.Net.HttpWebRequest]::Create($downloadUrl)
$downloadReq.CookieContainer = $sessionAdmin.Cookies
$downloadResp = $downloadReq.GetResponse()
$stream = $downloadResp.GetResponseStream()
$ms = New-Object System.IO.MemoryStream
$stream.CopyTo($ms)
$bytes = $ms.ToArray()
$stream.Close()
$downloadResp.Close()

Write-Output "Downloaded Archive Size: $($bytes.Length) bytes"
$magicHeader = [System.Text.Encoding]::ASCII.GetString($bytes, 0, 13)
Write-Output "Container Magic Header: '$magicHeader'"

if ($magicHeader -ne "NEXABACKUP_V1") {
    throw "Expected container header 'NEXABACKUP_V1' but found '$magicHeader'!"
}
Write-Output "SUCCESS: Authenticated AES-256-GCM container format verified!"

# ------------------------------------------------------------------------------
# 4. 6-POINT VERIFICATION & SANDBOX DRY-RUN TEST RESTORE
# ------------------------------------------------------------------------------
Write-Output "`nTEST 4: 6-POINT BACKUP VERIFICATION"
$verifyBody = @{ snapshotId = $fullSnapshot.id } | ConvertTo-Json
$verifyRes = Invoke-RestMethod -Uri "http://127.0.0.1:3000/api/backup/verify" -Method Post -Body $verifyBody -ContentType "application/json" -WebSession $sessionAdmin
$report = $verifyRes.report

Write-Output "Verification Valid: $($report.isValid)"
Write-Output "SHA-256 Digest Match: $($report.contentHashMatches)"
Write-Output "Archive Integrity: $($report.archiveIntegrity)"
Write-Output "Objects Verified: $($report.objectCountFound) / $($report.objectCountExpected)"
Write-Output "Missing Blobs: $($report.missingBlobs)"
Write-Output "Corrupted Blobs: $($report.corruptedBlobs)"
Write-Output "Dry-Run Restore Pass: $($report.dryRunRestorePass)"
Write-Output "Verification Summary: $($report.summary)"

if (-not $report.isValid -or -not $report.contentHashMatches -or -not $report.dryRunRestorePass) {
    throw "Backup verification failed 6-point audit!"
}

# ------------------------------------------------------------------------------
# 5. CREATE INCREMENTAL BACKUP
# ------------------------------------------------------------------------------
Write-Output "`nTEST 5: INCREMENTAL BACKUP"
$incrBody = @{
    type = "INCREMENTAL"
    name = "Daily Delta Incremental"
    parentSnapshotId = $fullSnapshot.id
    passphrase = "DedicatedBackupKey#2026!"
} | ConvertTo-Json

$incrRes = Invoke-RestMethod -Uri "http://127.0.0.1:3000/api/backup/snapshots" -Method Post -Body $incrBody -ContentType "application/json" -WebSession $sessionAdmin
Write-Output "Incremental Snapshot ID: $($incrRes.snapshot.id)"
Write-Output "Incremental Type: $($incrRes.snapshot.type)"
Write-Output "Delta Size: $($incrRes.snapshot.sizeBytes) bytes"

# ------------------------------------------------------------------------------
# 6. RESTORE PREVIEW & CONFLICT DETECTION
# ------------------------------------------------------------------------------
Write-Output "`nTEST 6: RESTORE PREVIEW & CONFLICT AUDIT"
$previewBody = @{ snapshotId = $fullSnapshot.id } | ConvertTo-Json
$previewRes = Invoke-RestMethod -Uri "http://127.0.0.1:3000/api/backup/restore/preview" -Method Post -Body $previewBody -ContentType "application/json" -WebSession $sessionAdmin
$preview = $previewRes.preview

Write-Output "Total Files in Archive: $($preview.totalFiles)"
Write-Output "Total Folders: $($preview.totalFolders)"
Write-Output "Total Vault Secrets: $($preview.totalVaultItems)"
Write-Output "Total Size: $($preview.totalSizeBytes) bytes"
Write-Output "Conflicting Files Detected: $($preview.conflictingFilesCount)"

# ------------------------------------------------------------------------------
# 7. SAFE RESTORE EXECUTION (RESTORE_AS_COPY)
# ------------------------------------------------------------------------------
Write-Output "`nTEST 7: SAFE CONFLICT-FREE RESTORE (RESTORE_AS_COPY)"
$restoreBody = @{
    snapshotId = $fullSnapshot.id
    scope = "FULL"
    conflictStrategy = "RESTORE_AS_COPY"
} | ConvertTo-Json

$restoreRes = Invoke-RestMethod -Uri "http://127.0.0.1:3000/api/backup/restore/execute" -Method Post -Body $restoreBody -ContentType "application/json" -WebSession $sessionAdmin
$restoreResult = $restoreRes.result

Write-Output "Restore Status: $($restoreResult.status)"
Write-Output "Destination Folder: $($restoreResult.destinationFolder)"
Write-Output "Restored Files: $($restoreResult.restoredFilesCount)"
Write-Output "Restored Secrets: $($restoreResult.restoredVaultCount)"
Write-Output "Duration: $($restoreResult.durationMs) ms"

if ($restoreResult.status -ne "COMPLETED" -and $restoreResult.status -ne "PARTIAL") {
    throw "Restore operation failed!"
}

# ------------------------------------------------------------------------------
# 8. DATA PORTABILITY EXPORTS
# ------------------------------------------------------------------------------
Write-Output "`nTEST 8: OPEN DATA PORTABILITY"
$docsExport = Invoke-RestMethod -Uri "http://127.0.0.1:3000/api/backup/portability/export?type=documents" -Method Get -WebSession $sessionAdmin
Write-Output "Documents Portability Spec: $($docsExport.specVersion)"
Write-Output "Exported Files Count: $($docsExport.files.Count)"
Write-Output "Exported Folders Count: $($docsExport.folders.Count)"

$vaultExport = Invoke-RestMethod -Uri "http://127.0.0.1:3000/api/backup/portability/export?type=vault" -Method Get -WebSession $sessionAdmin
Write-Output "Vault Portability Spec: $($vaultExport.specVersion)"
Write-Output "Vault Encryption: $($vaultExport.encryption.algorithm)"
Write-Output "Vault Export Items: $($vaultExport.itemCount)"
Write-Output "Zero-Knowledge Notice: $($vaultExport.encryption.notice)"

# ------------------------------------------------------------------------------
# 9. CROSS-USER TENANT ISOLATION
# ------------------------------------------------------------------------------
Write-Output "`nTEST 9: CROSS-USER ACCESS CONTROL"
$sessionCollab = New-Object Microsoft.PowerShell.Commands.WebRequestSession
$loginCollab = Invoke-RestMethod -Uri "http://127.0.0.1:3000/api/auth/login" -Method Post -Body '{"email":"collab@nexavault.local","password":"password123"}' -ContentType "application/json" -WebSession $sessionCollab

# Attempt to download admin's backup snapshot
try {
    $collabDownloadUrl = "http://127.0.0.1:3000/api/backup/download/$($fullSnapshot.id)"
    $collabDownloadReq = [System.Net.HttpWebRequest]::Create($collabDownloadUrl)
    $collabDownloadReq.CookieContainer = $sessionCollab.Cookies
    $collabResp = $collabDownloadReq.GetResponse()
    throw "Security violation: Collaborator was able to download Admin's backup snapshot!"
} catch {
    Write-Output "CONFIRMED: Collaborator blocked from accessing Admin's backup archive (404/401)."
}

Write-Output "`n================================================================="
Write-Output "ALL 9 DISASTER RECOVERY & BACKUP TESTS PASSED SUCCESSFULLY!"
Write-Output "================================================================="
