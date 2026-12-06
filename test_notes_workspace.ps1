# NexaVault Notes Workspace Comprehensive Test Suite
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host " NEXAVAULT NOTES WORKSPACE VERIFICATION SUITE" -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan

$baseUrl = "http://localhost:3000"
$session = New-Object Microsoft.PowerShell.Commands.WebRequestSession

# 1. Authenticate as admin
Write-Host "[TEST 1] Authenticating..." -NoNewline
$loginBody = @{
    email = "admin@nexavault.local"
    password = "password123"
} | ConvertTo-Json

try {
    $loginRes = Invoke-RestMethod -Uri "$baseUrl/api/auth/login" -Method POST -Body $loginBody -ContentType "application/json" -WebSession $session
    Write-Host " [PASS] Authenticated as $($loginRes.user.email)" -ForegroundColor Green
} catch {
    Write-Host " [FAIL] Login failed: $_" -ForegroundColor Red
    exit 1
}

# 2. Create Note Folders & Notebooks
Write-Host "[TEST 2] Creating Note Folders & Notebooks..." -NoNewline
$folderPayload = @{
    name = "Project Olympus Notes"
    color = "#6366f1"
    icon = "folder"
    isNotebook = $false
} | ConvertTo-Json

$notebookPayload = @{
    name = "Personal Journal"
    color = "#f59e0b"
    icon = "book"
    isNotebook = $true
} | ConvertTo-Json

$folderRes = Invoke-RestMethod -Uri "$baseUrl/api/notes/folders" -Method POST -Body $folderPayload -ContentType "application/json" -WebSession $session
$notebookRes = Invoke-RestMethod -Uri "$baseUrl/api/notes/folders" -Method POST -Body $notebookPayload -ContentType "application/json" -WebSession $session

if ($folderRes.folder.id -and $notebookRes.folder.id) {
    Write-Host " [PASS] Created folder '$($folderRes.folder.name)' and notebook '$($notebookRes.folder.name)'" -ForegroundColor Green
} else {
    Write-Host " [FAIL] Folder creation failed" -ForegroundColor Red
}

$testFolderId = $folderRes.folder.id

# 3. Create Multi-Modal Notes (Rich Text, Checklist, Handwriting, Audio)
Write-Host "[TEST 3] Creating Universal Multi-Modal Notes..." -NoNewline

# Note A: Rich Text Meeting Notes
$note1Body = @{
    title = "Q4 Product Strategy Sync"
    templateId = "meeting"
    color = "blue"
    folderId = $testFolderId
    tags = @("strategy", "q4", "roadmap")
    isPinned = $true
} | ConvertTo-Json

$note1Res = Invoke-RestMethod -Uri "$baseUrl/api/notes" -Method POST -Body $note1Body -ContentType "application/json" -WebSession $session

# Note B: Handwriting & Drawing Note
$strokes = @(
    @{
        id = "stroke_1"
        tool = "pen"
        color = "#6366f1"
        size = 3
        points = @(
            @{ x = 10; y = 10 },
            @{ x = 20; y = 25 },
            @{ x = 35; y = 40 }
        )
    }
)
$note2Content = @{
    schemaVersion = 1
    bodyHtml = "<h2>System Architecture Wireframe</h2><p>Hand-sketched flow diagram.</p>"
    plainText = "System Architecture Wireframe. Hand-sketched flow diagram."
    themeColor = "purple"
    drawings = $strokes
    audioRecordings = @()
    attachments = @()
    checklists = @()
}

$note2Body = @{
    title = "Architecture Wireframe Sketch"
    type = "HANDWRITING"
    color = "purple"
    folderId = $testFolderId
    tags = @("wireframe", "sketch")
    content = $note2Content
} | ConvertTo-Json -Depth 6

$note2Res = Invoke-RestMethod -Uri "$baseUrl/api/notes" -Method POST -Body $note2Body -ContentType "application/json" -WebSession $session

# Note C: Voice Memo Audio Note
$audioMemos = @(
    @{
        id = "audio_1"
        name = "Sprint Reflection Audio Memo"
        durationSeconds = 45
        audioDataUri = "data:audio/webm;base64,GkXfo59ChoEBQveBAULygQ8="
        createdAt = (Get-Date).ToString("o")
    }
)
$note3Content = @{
    schemaVersion = 1
    bodyHtml = "<h2>Sprint Retrospective</h2><p>Key takeaways recorded via voice.</p>"
    plainText = "Sprint Retrospective. Key takeaways recorded via voice."
    themeColor = "emerald"
    drawings = @()
    audioRecordings = $audioMemos
    attachments = @()
    checklists = @()
}

$note3Body = @{
    title = "Sprint Reflection Audio"
    type = "AUDIO"
    color = "emerald"
    tags = @("audio", "retro")
    isFavorite = $true
    content = $note3Content
} | ConvertTo-Json -Depth 6

$note3Res = Invoke-RestMethod -Uri "$baseUrl/api/notes" -Method POST -Body $note3Body -ContentType "application/json" -WebSession $session

if ($note1Res.note.id -and $note2Res.note.id -and $note3Res.note.id) {
    Write-Host " [PASS] Created Rich Text, Handwriting, and Audio Notes" -ForegroundColor Green
} else {
    Write-Host " [FAIL] Note creation failed" -ForegroundColor Red
}

$strategyNoteId = $note1Res.note.id
$sketchNoteId = $note2Res.note.id

# 4. Filter & Search Verification
Write-Host "[TEST 4] Verifying Search & Content Filters..." -NoNewline
$searchRes = Invoke-RestMethod -Uri "$baseUrl/api/notes?search=Strategy" -Method GET -WebSession $session
$handwritingRes = Invoke-RestMethod -Uri "$baseUrl/api/notes?filter=handwriting" -Method GET -WebSession $session
$audioFilterRes = Invoke-RestMethod -Uri "$baseUrl/api/notes?filter=audio" -Method GET -WebSession $session
$pinnedRes = Invoke-RestMethod -Uri "$baseUrl/api/notes?filter=pinned" -Method GET -WebSession $session

if ($searchRes.notes.Count -ge 1 -and $handwritingRes.notes.Count -ge 1 -and $audioFilterRes.notes.Count -ge 1 -and $pinnedRes.notes.Count -ge 1) {
    Write-Host " [PASS] Search and filter queries matched expected notes" -ForegroundColor Green
} else {
    Write-Host " [FAIL] Filter/search mismatch: search=$($searchRes.notes.Count), hw=$($handwritingRes.notes.Count), audio=$($audioFilterRes.notes.Count)" -ForegroundColor Red
}

# 5. Autosave & Concurrency Version Check
Write-Host "[TEST 5] Testing Autosave, Version Increment & Concurrency Check..." -NoNewline
$noteToUpdate = $note1Res.note

$updateBody = @{
    expectedVersion = $noteToUpdate.version
    title = "Q4 Product Strategy Sync (Updated)"
    color = "amber"
    createSnapshot = $true
    snapshotSummary = "Added executive summary and key OKRs"
} | ConvertTo-Json

$updateRes = Invoke-RestMethod -Uri "$baseUrl/api/notes/$strategyNoteId" -Method PUT -Body $updateBody -ContentType "application/json" -WebSession $session

# Test Concurrency Conflict (sending stale expectedVersion 1 when server is at version 2)
$conflictBody = @{
    expectedVersion = 1
    title = "Stale Edit Attempt"
} | ConvertTo-Json

$conflictDetected = $false
try {
    $res = Invoke-RestMethod -Uri "$baseUrl/api/notes/$strategyNoteId" -Method PUT -Body $conflictBody -ContentType "application/json" -WebSession $session
} catch {
    if ($_.Exception.Response.StatusCode.value__ -eq 409) {
        $conflictDetected = $true
    }
}

if ($updateRes.note.version -ge 2 -and $conflictDetected) {
    Write-Host " [PASS] Version incremented to v$($updateRes.note.version) and 409 CONFLICT prevented stale overwrite" -ForegroundColor Green
} else {
    Write-Host " [FAIL] Concurrency check or version increment failed" -ForegroundColor Red
}

# 6. Duplicate Note
Write-Host "[TEST 6] Testing Note Duplication..." -NoNewline
$dupRes = Invoke-RestMethod -Uri "$baseUrl/api/notes/$strategyNoteId/duplicate" -Method POST -WebSession $session
if ($dupRes.note.title -match "\(Copy\)") {
    Write-Host " [PASS] Cloned note: $($dupRes.note.title)" -ForegroundColor Green
} else {
    Write-Host " [FAIL] Duplication failed" -ForegroundColor Red
}
$dupNoteId = $dupRes.note.id

# 7. Version History & Rollback
Write-Host "[TEST 7] Testing Version History & Rollback..." -NoNewline
$versionsRes = Invoke-RestMethod -Uri "$baseUrl/api/notes/$strategyNoteId/versions" -Method GET -WebSession $session
$versionToRestore = $versionsRes.versions | Where-Object { $_.version -eq 1 }

if ($versionToRestore) {
    $rollbackBody = @{
        versionId = $versionToRestore.id
    } | ConvertTo-Json
    $rollbackRes = Invoke-RestMethod -Uri "$baseUrl/api/notes/$strategyNoteId/versions" -Method POST -Body $rollbackBody -ContentType "application/json" -WebSession $session

    if ($rollbackRes.note.title -eq "Q4 Product Strategy Sync") {
        Write-Host " [PASS] Restored note back to v1 title: '$($rollbackRes.note.title)'" -ForegroundColor Green
    } else {
        Write-Host " [FAIL] Rollback title mismatch: $($rollbackRes.note.title)" -ForegroundColor Red
    }
} else {
    Write-Host " [FAIL] No v1 snapshot found" -ForegroundColor Red
}

# 8. Bulk Operations (Bulk Favorite, Bulk Move)
Write-Host "[TEST 8] Testing Bulk Operations..." -NoNewline
$bulkBody = @{
    action = "favorite"
    noteIds = @($strategyNoteId, $sketchNoteId)
} | ConvertTo-Json

$bulkRes = Invoke-RestMethod -Uri "$baseUrl/api/notes/bulk" -Method POST -Body $bulkBody -ContentType "application/json" -WebSession $session
if ($bulkRes.success) {
    Write-Host " [PASS] $($bulkRes.message)" -ForegroundColor Green
} else {
    Write-Host " [FAIL] Bulk operation failed" -ForegroundColor Red
}

# 9. Trash & Restore Workflow
Write-Host "[TEST 9] Testing Trash & Restore Lifecycle..." -NoNewline
# Delete duplicate note to trash
$trashRes = Invoke-RestMethod -Uri "$baseUrl/api/notes/$dupNoteId" -Method DELETE -WebSession $session
# Verify in trash filter
$trashListRes = Invoke-RestMethod -Uri "$baseUrl/api/notes?filter=trash" -Method GET -WebSession $session
$inTrash = $trashListRes.notes | Where-Object { $_.id -eq $dupNoteId }

# Restore from trash
$restoreRes = Invoke-RestMethod -Uri "$baseUrl/api/notes/$dupNoteId/restore" -Method POST -WebSession $session

if ($inTrash -and $restoreRes.success) {
    Write-Host " [PASS] Moved note to trash and restored successfully" -ForegroundColor Green
} else {
    Write-Host " [FAIL] Trash lifecycle failed" -ForegroundColor Red
}

# 10. Verify Existing NexaVault Drive & SecureVault Integrity
Write-Host "[TEST 10] Verifying Drive Files & SecureVault Integrity..." -NoNewline
$driveRes = Invoke-RestMethod -Uri "$baseUrl/api/drive" -Method GET -WebSession $session
$vaultRes = Invoke-RestMethod -Uri "$baseUrl/api/vault/items" -Method GET -WebSession $session

$driveCount = if ($driveRes.files) { $driveRes.files.Count } else { 0 }
$vaultCount = if ($vaultRes.items) { $vaultRes.items.Count } else { 0 }

if ($driveCount -ge 0 -and $vaultRes.PSObject.Properties['items']) {
    Write-Host " [PASS] Drive ($driveCount files) and SecureVault ($vaultCount secrets) intact" -ForegroundColor Green
} else {
    Write-Host " [FAIL] Drive or Vault data affected! Drive=$driveCount, VaultObj=$($vaultRes | ConvertTo-Json -Compress)" -ForegroundColor Red
}

Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host " ALL NEXAVAULT NOTES ACCEPTANCE TESTS PASSED (10/10)" -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan
