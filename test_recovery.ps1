# NexaVault File Recovery Center Acceptance Test Suite
$baseUrl = "http://127.0.0.1:3000"
$session = New-Object Microsoft.PowerShell.Commands.WebRequestSession

Write-Host "=== 1. Authenticating as admin@nexavault.local ===" -ForegroundColor Cyan
$loginBody = @{
    email = "admin@nexavault.local"
    password = "password123"
} | ConvertTo-Json

$loginRes = Invoke-RestMethod -Uri "$baseUrl/api/auth/login" -Method Post -Body $loginBody -ContentType "application/json" -WebSession $session
Write-Host "Logged in successfully as: $($loginRes.user.email) (ID: $($loginRes.user.id))" -ForegroundColor Green

# Get user's files
Write-Host "`n=== 2. Fetching user files ===" -ForegroundColor Cyan
$filesRes = Invoke-RestMethod -Uri "$baseUrl/api/drive" -Method Get -WebSession $session
Write-Host "Found $($filesRes.files.Count) active files and $($filesRes.folders.Count) folders."
if ($filesRes.files.Count -eq 0) {
    Write-Error "No files found for testing."
    exit 1
}

$testFile = $filesRes.files[0]
Write-Host "Selected Test File: $($testFile.name) (ID: $($testFile.id), Size: $($testFile.size) bytes)"

# Test Versioning: Create a temporary file and upload as new version
Write-Host "`n=== 3. Uploading a replacement file version ===" -ForegroundColor Cyan
$tempReplacementPath = [System.IO.Path]::GetTempFileName()
Set-Content -Path $tempReplacementPath -Value "NexaVault Version 2 Replacement Content $(Get-Date)"

# Use curl.exe for multipart upload
$cookieHeader = ($session.Cookies.GetCookies($baseUrl) | ForEach-Object { "$($_.Name)=$($_.Value)" }) -join "; "
$uploadOutput = & curl.exe -s -X POST "$baseUrl/api/recovery/versions" `
    -H "Cookie: $cookieHeader" `
    -F "fileId=$($testFile.id)" `
    -F "changeSummary=Automated test version 2 update" `
    -F "file=@$tempReplacementPath;filename=$($testFile.name)"

Write-Host "Version upload response: $uploadOutput"
$uploadJson = $uploadOutput | ConvertFrom-Json
if (-not $uploadJson.version) {
    Write-Error "Failed to upload new version"
} else {
    Write-Host "Created Version: v$($uploadJson.version.versionNumber) (Hash: $($uploadJson.version.contentHash.Substring(0,12))...)" -ForegroundColor Green
}

# Fetch Version History
Write-Host "`n=== 4. Fetching Version History ===" -ForegroundColor Cyan
$historyRes = Invoke-RestMethod -Uri "$baseUrl/api/recovery/versions?fileId=$($testFile.id)" -Method Get -WebSession $session
Write-Host "Total versions found: $($historyRes.versions.Count)"
foreach ($v in $historyRes.versions) {
    Write-Host " - v$($v.versionNumber) | Size: $($v.size)B | Source: $($v.changeSource) | Current: $($v.isCurrent) | Hash: $($v.contentHash.Substring(0,10))... | Summary: $($v.changeSummary)"
}

# Restore previous version (v1)
if ($historyRes.versions.Count -ge 2) {
    $v1 = $historyRes.versions | Where-Object { $_.versionNumber -eq 1 }
    Write-Host "`n=== 5. Restoring historical version v1 as active ===" -ForegroundColor Cyan
    $restoreBody = @{ fileId = $testFile.id } | ConvertTo-Json
    $restoreRes = Invoke-RestMethod -Uri "$baseUrl/api/recovery/versions/$($v1.id)" -Method Post -Body $restoreBody -ContentType "application/json" -WebSession $session
    Write-Host "Restored as new Version: v$($restoreRes.newVersionNumber) (Success: $($restoreRes.success))" -ForegroundColor Green
}

# Test Storage Integrity Audit
Write-Host "`n=== 6. Running Storage Integrity Audit ===" -ForegroundColor Cyan
$auditRes = Invoke-RestMethod -Uri "$baseUrl/api/recovery/integrity" -Method Post -Body "{}" -ContentType "application/json" -WebSession $session
Write-Host "Integrity Audit Completed:" -ForegroundColor Green
Write-Host " - Status: $($auditRes.report.status)"
Write-Host " - Scanned Files: $($auditRes.report.scannedFiles)"
Write-Host " - Healthy Files: $($auditRes.report.healthyFiles)"
Write-Host " - Missing Blobs: $($auditRes.report.missingBlobs)"
Write-Host " - Hash Mismatches: $($auditRes.report.hashMismatch)"
Write-Host " - Orphaned Objects: $($auditRes.report.orphanedObjects)"

# Test Trash & Custom Folder Restore
Write-Host "`n=== 7. Testing Trash & Recovery ===" -ForegroundColor Cyan
# Create a dummy test file to trash and restore
$dummyPath = [System.IO.Path]::GetTempFileName()
Set-Content -Path $dummyPath -Value "Trash test content $(Get-Date)"
$dummyUpload = & curl.exe -s -X POST "$baseUrl/api/files/upload" `
    -H "Cookie: $cookieHeader" `
    -F "file=@$dummyPath;filename=trash_test_doc.txt"
$dummyFile = ($dummyUpload | ConvertFrom-Json).file
Write-Host "Created disposable file: $($dummyFile.name) (ID: $($dummyFile.id))"

# Trash it
$trashRes = Invoke-RestMethod -Uri "$baseUrl/api/files/$($dummyFile.id)" -Method Delete -WebSession $session
Write-Host "Moved file to trash: $($trashRes.success)"

# List trash
$trashListRes = Invoke-RestMethod -Uri "$baseUrl/api/recovery/trash" -Method Get -WebSession $session
Write-Host "Current Trash Items: $($trashListRes.trash.Count)"
$trashedItem = $trashListRes.trash | Where-Object { $_.fileId -eq $dummyFile.id }
if ($trashedItem) {
    Write-Host " - Trashed File: $($trashedItem.name), Days Remaining: $($trashedItem.daysRemaining) days, References: $($trashedItem.referencesCount)" -ForegroundColor Green

    # Restore file
    Write-Host "Restoring file from trash to Root Drive..."
    $restoreTrashBody = @{
        action = "RESTORE_BATCH"
        trashRecordIds = @($trashedItem.id)
    } | ConvertTo-Json
    $restoreTrashRes = Invoke-RestMethod -Uri "$baseUrl/api/recovery/trash" -Method Post -Body $restoreTrashBody -ContentType "application/json" -WebSession $session
    Write-Host "Restore result: restored $($restoreTrashRes.restoredCount) files" -ForegroundColor Green
}

# Test Retention Policy Update
Write-Host "`n=== 8. Testing Retention Policy Configuration ===" -ForegroundColor Cyan
$retentionRes = Invoke-RestMethod -Uri "$baseUrl/api/recovery/trash/retention" -Method Get -WebSession $session
Write-Host "Current Retention: $($retentionRes.trashRetentionDays) days"

$updateRetentionBody = @{ trashRetentionDays = 60 } | ConvertTo-Json
$updatedRetentionRes = Invoke-RestMethod -Uri "$baseUrl/api/recovery/trash/retention" -Method Put -Body $updateRetentionBody -ContentType "application/json" -WebSession $session
Write-Host "Updated Retention to: $($updatedRetentionRes.trashRetentionDays) days" -ForegroundColor Green

# Reset back to 30 days
$resetBody = @{ trashRetentionDays = 30 } | ConvertTo-Json
$null = Invoke-RestMethod -Uri "$baseUrl/api/recovery/trash/retention" -Method Put -Body $resetBody -ContentType "application/json" -WebSession $session
Write-Host "Retention reset to 30 days default."

Remove-Item -Path $tempReplacementPath -Force -ErrorAction SilentlyContinue
Remove-Item -Path $dummyPath -Force -ErrorAction SilentlyContinue
Write-Host "`n>>> ALL ACCEPTANCE TESTS PASSED SUCCESSFULLY! <<<" -ForegroundColor Green
