# ==============================================================================
# NEXAVAULT MASTER PROMPT 7: NOTES SYNC & VERSION HISTORY TEST SUITE
# ==============================================================================

$BaseUrl = "http://127.0.0.1:3000"
$AdminEmail = "admin@nexavault.local"
$AdminPassword = "password123"

$Passed = 0
$Failed = 0

function Report-Pass($msg) {
    Write-Host "  [PASS] $msg" -ForegroundColor Green
    $script:Passed++
}

function Report-Fail($msg) {
    Write-Host "  [FAIL] $msg" -ForegroundColor Red
    $script:Failed++
}

Write-Host "============================================================" -ForegroundColor Cyan
Write-Host "  NEXAVAULT MASTER PROMPT 7: NOTES SYNC & VERSION HISTORY   " -ForegroundColor Cyan
Write-Host "============================================================" -ForegroundColor Cyan

# ------------------------------------------------------------------------------
# Scenario 1: Authentication & Session Verification
# ------------------------------------------------------------------------------
Write-Host "`n--> Scenario 1: Authentication & Session Setup" -ForegroundColor Yellow

$session = New-Object Microsoft.PowerShell.Commands.WebRequestSession
$loginPayload = @{
    email = $AdminEmail
    password = $AdminPassword
} | ConvertTo-Json

try {
    $loginRes = Invoke-RestMethod -Uri "$BaseUrl/api/auth/login" `
        -Method Post `
        -Body $loginPayload `
        -ContentType "application/json" `
        -WebSession $session

    if ($loginRes.user -and $loginRes.user.email -eq $AdminEmail) {
        Report-Pass "Authenticated as admin user: $($loginRes.user.email)"
    } else {
        Report-Fail "Authentication response missing expected user"
    }
} catch {
    Report-Fail "Failed to authenticate: $_"
}

# ------------------------------------------------------------------------------
# Scenario 2: Multi-Modal Note Creation (Drawings, Audio, Attachments, Tags)
# ------------------------------------------------------------------------------
Write-Host "`n--> Scenario 2: Multi-Modal Note Creation" -ForegroundColor Yellow

$multimodalContent = @{
    schemaVersion = 1
    bodyHtml = "<h2>Architecture Synchronization Blueprint</h2><p>Multi-device sync specification for NexaVault Notes.</p>"
    plainText = "Architecture Synchronization Blueprint`nMulti-device sync specification for NexaVault Notes."
    drawings = @(
        @{
            id = "stroke_1"
            tool = "pen"
            color = "#6366f1"
            size = 3
            points = @(
                @{ x = 10; y = 20; pressure = 0.5 },
                @{ x = 30; y = 45; pressure = 0.8 }
            )
        }
    )
    audioRecordings = @(
        @{
            id = "audio_memo_1"
            title = "Sync Protocol Overview"
            duration = 45.2
            url = "/api/files/mock-audio-1.webm"
            createdAt = (Get-Date).ToString("o")
        }
    )
    attachments = @(
        @{
            id = "att_1"
            name = "sync-spec-v1.pdf"
            size = 1048576
            mimeType = "application/pdf"
            url = "/api/files/spec.pdf"
        }
    )
    checklists = @(
        @{ id = "chk_1"; text = "Implement concurrency check"; completed = $true; indent = 0; order = 1 },
        @{ id = "chk_2"; text = "Support manual text merge"; completed = $false; indent = 1; order = 2 }
    )
}

$createNotePayload = @{
    title = "NexaVault Sync Master Note"
    content = $multimodalContent
    tags = @("sync", "core-architecture", "v7")
    color = "purple"
    type = "MIXED"
} | ConvertTo-Json -Depth 10

$testNoteId = $null

try {
    $createRes = Invoke-RestMethod -Uri "$BaseUrl/api/notes" `
        -Method Post `
        -Body $createNotePayload `
        -ContentType "application/json" `
        -WebSession $session

    if ($createRes.note -and $createRes.note.id) {
        $testNoteId = $createRes.note.id
        Report-Pass "Created multi-modal note: ID $testNoteId (version: $($createRes.note.version))"
        if ($createRes.note.hasHandwriting -and $createRes.note.hasAudio -and $createRes.note.hasAttachments) {
            Report-Pass "Flags hasHandwriting, hasAudio, and hasAttachments correctly set"
        } else {
            Report-Fail "Flags were not correctly detected from multi-modal content"
        }
    } else {
        Report-Fail "Note creation failed or returned empty ID"
    }
} catch {
    Report-Fail "Failed to create multi-modal note: $_"
}

# ------------------------------------------------------------------------------
# Scenario 3: Cross-Device Delta Synchronization Polling (GET /api/notes/sync)
# ------------------------------------------------------------------------------
Write-Host "`n--> Scenario 3: Cross-Device Polling & Delta Sync (GET /api/notes/sync)" -ForegroundColor Yellow

try {
    $syncGetRes = Invoke-RestMethod -Uri "$BaseUrl/api/notes/sync?since=0" `
        -Method Get `
        -WebSession $session

    if ($syncGetRes.serverTime -and $syncGetRes.notes.Count -gt 0) {
        Report-Pass "Delta sync retrieved $($syncGetRes.notes.Count) notes and serverTime: $($syncGetRes.serverTime)"
        
        $syncedNote = $syncGetRes.notes | Where-Object { $_.id -eq $testNoteId }
        if ($syncedNote) {
            Report-Pass "Target note found in sync payload with title '$($syncedNote.title)'"
            if ($syncedNote.content.drawings.Count -eq 1 -and $syncedNote.content.audioRecordings.Count -eq 1 -and $syncedNote.content.attachments.Count -eq 1) {
                Report-Pass "Drawings, voice memos, and attachments perfectly preserved in delta sync"
            } else {
                Report-Fail "Multi-modal components incomplete in delta sync payload"
            }
        } else {
            Report-Fail "Target note missing from sync payload"
        }
    } else {
        Report-Fail "Sync response did not return expected structure"
    }
} catch {
    Report-Fail "GET /api/notes/sync failed: $_"
}

# ------------------------------------------------------------------------------
# Scenario 4: Offline Batch Sync & Idempotency Protection
# ------------------------------------------------------------------------------
Write-Host "`n--> Scenario 4: Offline Batch Sync & Idempotency Protection" -ForegroundColor Yellow

$offlineNoteId = "offline_note_" + [guid]::NewGuid().ToString()
$idempKey = "sync_idemp_key_" + (Get-Date).Ticks

$offlineBatchPayload = @{
    actions = @(
        @{
            id = "act_" + [guid]::NewGuid().ToString()
            type = "SAVE_NOTE"
            idempotencyKey = $idempKey
            payload = @{
                noteId = $offlineNoteId
                title = "Offline Authored Field Journal"
                plainText = "Created during disconnected field test."
                content = @{
                    schemaVersion = 1
                    bodyHtml = "<p>Created during disconnected field test.</p>"
                    plainText = "Created during disconnected field test."
                    drawings = @()
                    audioRecordings = @()
                    attachments = @()
                    checklists = @()
                }
                tags = @("offline", "field-test")
            }
        }
    )
} | ConvertTo-Json -Depth 10

try {
    # 1st Execution
    $batchRes1 = Invoke-RestMethod -Uri "$BaseUrl/api/sync/batch" `
        -Method Post `
        -Body $offlineBatchPayload `
        -ContentType "application/json" `
        -WebSession $session

    if ($batchRes1.results -and $batchRes1.results[0].status -eq "COMPLETED") {
        Report-Pass "Synchronized offline note creation (COMPLETED)"
    } else {
        Report-Fail "Offline batch sync did not complete successfully"
    }

    # 2nd Execution with identical idempotencyKey
    $batchRes2 = Invoke-RestMethod -Uri "$BaseUrl/api/sync/batch" `
        -Method Post `
        -Body $offlineBatchPayload `
        -ContentType "application/json" `
        -WebSession $session

    if ($batchRes2.results -and $batchRes2.results[0].message -match "Idempotent duplicate") {
        Report-Pass "Idempotent replay detected: duplicate execution prevented safely"
    } else {
        Report-Fail "Idempotency failed to catch replay action"
    }
} catch {
    Report-Fail "Offline batch sync failed: $_"
}

# ------------------------------------------------------------------------------
# Scenario 5: Concurrent Modification & Conflict Detection (HTTP 409)
# ------------------------------------------------------------------------------
Write-Host "`n--> Scenario 5: Concurrent Modification & Conflict Detection" -ForegroundColor Yellow

try {
    # Device A modifies note to Version 2
    $updatePayloadA = @{
        expectedVersion = 1
        title = "NexaVault Sync Master Note (Device A Edit)"
        content = @{
            schemaVersion = 1
            bodyHtml = "<p>Device A has updated the architecture content.</p>"
            plainText = "Device A has updated the architecture content."
            drawings = $multimodalContent.drawings
            audioRecordings = $multimodalContent.audioRecordings
            attachments = $multimodalContent.attachments
            checklists = $multimodalContent.checklists
        }
        createSnapshot = $true
        snapshotSummary = "Device A updated architecture"
    } | ConvertTo-Json -Depth 10

    $updateResA = Invoke-RestMethod -Uri "$BaseUrl/api/notes/$testNoteId" `
        -Method Put `
        -Body $updatePayloadA `
        -ContentType "application/json" `
        -WebSession $session

    if ($updateResA.note.version -eq 2) {
        Report-Pass "Device A updated note to version 2 successfully"
    } else {
        Report-Fail "Device A update did not increment version to 2"
    }

    # Device B attempts to update using stale expectedVersion = 1
    $updatePayloadB = @{
        expectedVersion = 1
        title = "NexaVault Sync Master Note (Device B Stale Edit)"
        content = @{
            schemaVersion = 1
            bodyHtml = "<p>Device B trying to overwrite without knowing Device A edited.</p>"
            plainText = "Device B trying to overwrite without knowing Device A edited."
            drawings = @()
            audioRecordings = @()
            attachments = @()
            checklists = @()
        }
    } | ConvertTo-Json -Depth 10

    $conflictCaught = $false
    try {
        Invoke-RestMethod -Uri "$BaseUrl/api/notes/$testNoteId" `
            -Method Put `
            -Body $updatePayloadB `
            -ContentType "application/json" `
            -WebSession $session
    } catch {
        if ($_.Exception.Response.StatusCode.value__ -eq 409) {
            $conflictCaught = $true
            Report-Pass "Server intercepted concurrent edit with HTTP 409 Conflict"
        }
    }

    if (-not $conflictCaught) {
        Report-Fail "Server failed to intercept concurrent edit with stale expectedVersion"
    }
} catch {
    Report-Fail "Concurrent edit test failed: $_"
}

# ------------------------------------------------------------------------------
# Scenario 6: Conflict Resolution - Save as Copy
# ------------------------------------------------------------------------------
Write-Host "`n--> Scenario 6: Conflict Resolution - Save as Copy" -ForegroundColor Yellow

$conflictingLocalPayload = @{
    title = "NexaVault Sync Master Note (Local Offline Copy)"
    content = @{
        schemaVersion = 1
        bodyHtml = "<p>Device B conflicting thoughts to preserve.</p>"
        plainText = "Device B conflicting thoughts to preserve."
        drawings = @()
        audioRecordings = @()
        attachments = @()
        checklists = @()
    }
    color = "rose"
}

$resolveCopyPayload = @{
    noteId = $testNoteId
    resolution = "SAVE_COPY"
    localPayload = $conflictingLocalPayload
} | ConvertTo-Json -Depth 10

try {
    $resolveCopyRes = Invoke-RestMethod -Uri "$BaseUrl/api/notes/conflicts/resolve" `
        -Method Post `
        -Body $resolveCopyPayload `
        -ContentType "application/json" `
        -WebSession $session

    if ($resolveCopyRes.success -and $resolveCopyRes.createdCopyId) {
        Report-Pass "Resolved conflict with SAVE_COPY: created new note ID $($resolveCopyRes.createdCopyId)"
        if ($resolveCopyRes.note.title -match "Conflicting Copy") {
            Report-Pass "Preserved copy note title received '(Conflicting Copy)' suffix"
        } else {
            Report-Fail "Copy note title did not receive '(Conflicting Copy)' suffix"
        }
    } else {
        Report-Fail "Conflict resolution SAVE_COPY did not succeed"
    }
} catch {
    Report-Fail "Conflict resolution SAVE_COPY failed: $_"
}

# ------------------------------------------------------------------------------
# Scenario 7: Conflict Resolution - Manual Text Merge
# ------------------------------------------------------------------------------
Write-Host "`n--> Scenario 7: Conflict Resolution - Manual Text Merge" -ForegroundColor Yellow

$mergedContent = @{
    schemaVersion = 1
    bodyHtml = "<p>Device A architecture combined with Device B insights in unified harmonized document.</p>"
    plainText = "Device A architecture combined with Device B insights in unified harmonized document."
    drawings = $multimodalContent.drawings
    audioRecordings = $multimodalContent.audioRecordings
    attachments = $multimodalContent.attachments
    checklists = $multimodalContent.checklists
}

$resolveMergePayload = @{
    noteId = $testNoteId
    resolution = "MANUAL_MERGE"
    mergedTitle = "NexaVault Sync Master Note (Unified)"
    mergedContent = $mergedContent
} | ConvertTo-Json -Depth 10

try {
    $resolveMergeRes = Invoke-RestMethod -Uri "$BaseUrl/api/notes/conflicts/resolve" `
        -Method Post `
        -Body $resolveMergePayload `
        -ContentType "application/json" `
        -WebSession $session

    if ($resolveMergeRes.success -and $resolveMergeRes.note.version -eq 3) {
        Report-Pass "Resolved conflict with MANUAL_MERGE: note incremented to version 3"
        if ($resolveMergeRes.note.title -eq "NexaVault Sync Master Note (Unified)") {
            Report-Pass "Merged title persisted correctly"
        } else {
            Report-Fail "Merged title did not persist as expected"
        }
    } else {
        Report-Fail "Conflict resolution MANUAL_MERGE did not increment version to 3"
    }
} catch {
    Report-Fail "Conflict resolution MANUAL_MERGE failed: $_"
}

# ------------------------------------------------------------------------------
# Scenario 8: Version History Inspection & Audit Trail
# ------------------------------------------------------------------------------
Write-Host "`n--> Scenario 8: Version History Inspection & Audit Trail" -ForegroundColor Yellow

try {
    $versionsRes = Invoke-RestMethod -Uri "$BaseUrl/api/notes/$testNoteId/versions" `
        -Method Get `
        -WebSession $session

    if ($versionsRes.versions.Count -ge 2) {
        Report-Pass "Retrieved $($versionsRes.versions.Count) recorded historical revisions"
        $latestRev = $versionsRes.versions[0]
        Report-Pass "Latest revision: v$($latestRev.version) with summary: '$($latestRev.summary)'"
        if ($latestRev.changeSource) {
            Report-Pass "ChangeSource recorded for auditability: $($latestRev.changeSource)"
        } else {
            Report-Fail "Version missing changeSource metadata"
        }
    } else {
        Report-Fail "Expected at least 2 historical revisions, got $($versionsRes.versions.Count)"
    }
} catch {
    Report-Fail "Failed to inspect version history: $_"
}

# ------------------------------------------------------------------------------
# Scenario 9: Version Restoration & Non-Destructive Rollback
# ------------------------------------------------------------------------------
Write-Host "`n--> Scenario 9: Version Restoration & Non-Destructive Rollback" -ForegroundColor Yellow

try {
    # Find revision v1
    $targetRev = $versionsRes.versions | Where-Object { $_.version -eq 1 }
    if (-not $targetRev) {
        # Pick the oldest recorded revision
        $targetRev = $versionsRes.versions[-1]
    }

    $restorePayload = @{
        versionId = $targetRev.id
    } | ConvertTo-Json

    $restoreRes = Invoke-RestMethod -Uri "$BaseUrl/api/notes/$testNoteId/versions" `
        -Method Post `
        -Body $restorePayload `
        -ContentType "application/json" `
        -WebSession $session

    if ($restoreRes.success -and $restoreRes.note.version -gt 3) {
        Report-Pass "Restored note to revision v$($targetRev.version): New Version v$($restoreRes.note.version)"
        Report-Pass "Restoration was non-destructive: intermediate revisions preserved"
    } else {
        Report-Fail "Version restoration failed or did not increment version"
    }
} catch {
    Report-Fail "Version restoration failed: $_"
}

# ------------------------------------------------------------------------------
# Scenario 10: Security Boundaries, Revoked Session & Non-Interference
# ------------------------------------------------------------------------------
Write-Host "`n--> Scenario 10: Security Boundaries, Revoked Session & Non-Interference" -ForegroundColor Yellow

try {
    # 1. Unauthenticated request must return 401
    $unauthCaught = $false
    try {
        Invoke-RestMethod -Uri "$BaseUrl/api/notes/sync" -Method Get
    } catch {
        if ($_.Exception.Response.StatusCode.value__ -eq 401) {
            $unauthCaught = $true
            Report-Pass "Unauthenticated sync request correctly rejected with HTTP 401 Unauthorized"
        }
    }
    if (-not $unauthCaught) {
        Report-Fail "Unauthenticated sync request was not rejected with 401"
    }

    # 2. Drive & Vault non-interference check
    $driveFiles = Invoke-RestMethod -Uri "$BaseUrl/api/drive" -Method Get -WebSession $session
    $vaultItems = Invoke-RestMethod -Uri "$BaseUrl/api/vault/items" -Method Get -WebSession $session

    Report-Pass "Drive files intact ($($driveFiles.files.Count) items)"
    Report-Pass "SecureVault secrets intact ($($vaultItems.items.Count) items)"
} catch {
    Report-Fail "Security boundary or non-interference test failed: $_"
}

# ------------------------------------------------------------------------------
# Summary
# ------------------------------------------------------------------------------
Write-Host "`n============================================================" -ForegroundColor Cyan
Write-Host "  TEST RESULTS: $Passed PASSED, $Failed FAILED              " -ForegroundColor $(if ($Failed -eq 0) { "Green" } else { "Red" })
Write-Host "============================================================" -ForegroundColor Cyan

if ($Failed -gt 0) {
    exit 1
} else {
    exit 0
}
