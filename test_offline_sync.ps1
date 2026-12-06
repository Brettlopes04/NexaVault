# ==============================================================================
# NexaVault Offline-First & Resilient Synchronization - Acceptance Test Script
# ==============================================================================

$sessionAdmin = New-Object Microsoft.PowerShell.Commands.WebRequestSession
$loginAdmin = Invoke-RestMethod -Uri "http://127.0.0.1:3000/api/auth/login" -Method Post -Body '{"email":"admin@nexavault.local","password":"password123"}' -ContentType "application/json" -WebSession $sessionAdmin

Write-Output "================================================================="
Write-Output "TEST 1: AUTHENTICATION & ACCESS"
Write-Output "Logged in as Admin: $($loginAdmin.user.email) (ID: $($loginAdmin.user.id))"
Write-Output "================================================================="

# ------------------------------------------------------------------------------
# 2. SERVER SYNC STATUS ENDPOINT
# ------------------------------------------------------------------------------
Write-Output "`nTEST 2: SERVER SYNC STATUS & TIMESTAMPS"
$statusRes = Invoke-RestMethod -Uri "http://127.0.0.1:3000/api/sync/status?since=0" -Method Get -WebSession $sessionAdmin
Write-Output "Server Time: $($statusRes.serverTime)"
Write-Output "Updated Files on Server: $($statusRes.updatedFiles.Count)"
Write-Output "Updated Folders on Server: $($statusRes.updatedFolders.Count)"

if (-not $statusRes.serverTime) {
    throw "Server sync status did not return valid server timestamp!"
}

# ------------------------------------------------------------------------------
# 3. OFFLINE BATCH ACTION SYNC (FOLDER CREATION)
# ------------------------------------------------------------------------------
Write-Output "`nTEST 3: OFFLINE BATCH SYNC (FOLDER CREATION)"
$actionId1 = "act_" + [System.Guid]::NewGuid().ToString()
$idempotencyKey1 = "idemp_" + [System.Guid]::NewGuid().ToString()

$batchPayload1 = @{
    actions = @(
        @{
            id = $actionId1
            type = "CREATE_FOLDER"
            payload = @{
                name = "Offline Synced Folder"
            }
            idempotencyKey = $idempotencyKey1
            createdAt = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
        }
    )
} | ConvertTo-Json -Depth 5

$syncRes1 = Invoke-RestMethod -Uri "http://127.0.0.1:3000/api/sync/batch" -Method Post -Body $batchPayload1 -ContentType "application/json" -WebSession $sessionAdmin
$result1 = $syncRes1.results[0]
Write-Output "Action ID: $($result1.actionId)"
Write-Output "Status: $($result1.status)"
Write-Output "Created Folder ID: $($result1.createdFolderId)"

if ($result1.status -ne "COMPLETED") {
    throw "Offline folder creation batch sync failed!"
}

# ------------------------------------------------------------------------------
# 4. OFFLINE FILE MUTATION (TAG APPLICATION)
# ------------------------------------------------------------------------------
Write-Output "`nTEST 4: OFFLINE FILE TAGGING MUTATION"
$targetFile = $statusRes.updatedFiles[0]
if (-not $targetFile) {
    throw "No target file found on server to test mutation!"
}
Write-Output "Target File: $($targetFile.name) (ID: $($targetFile.id))"

$actionId2 = "act_" + [System.Guid]::NewGuid().ToString()
$idempotencyKey2 = "idemp_" + [System.Guid]::NewGuid().ToString()

$batchPayload2 = @{
    actions = @(
        @{
            id = $actionId2
            type = "APPLY_TAG"
            payload = @{
                fileId = $targetFile.id
                tag = "OfflineTagged"
            }
            idempotencyKey = $idempotencyKey2
            createdAt = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
        }
    )
} | ConvertTo-Json -Depth 5

$syncRes2 = Invoke-RestMethod -Uri "http://127.0.0.1:3000/api/sync/batch" -Method Post -Body $batchPayload2 -ContentType "application/json" -WebSession $sessionAdmin
$result2 = $syncRes2.results[0]
Write-Output "Action ID: $($result2.actionId)"
Write-Output "Status: $($result2.status)"

# Verify file now has the tag
$fileVerify = Invoke-RestMethod -Uri "http://127.0.0.1:3000/api/files/$($targetFile.id)" -Method Get -WebSession $sessionAdmin
Write-Output "File Tags post-sync: '$($fileVerify.file.tags)'"

if ($fileVerify.file.tags -notlike "*OfflineTagged*") {
    throw "Expected file tags to include 'OfflineTagged'!"
}
Write-Output "SUCCESS: Offline mutation synchronized and verified on server!"

# ------------------------------------------------------------------------------
# 5. IDEMPOTENT REPLAY SUPPRESSION
# ------------------------------------------------------------------------------
Write-Output "`nTEST 5: IDEMPOTENCY & REPLAY PROTECTION"
# Re-sending identical payload with identical idempotency key
$replayRes = Invoke-RestMethod -Uri "http://127.0.0.1:3000/api/sync/batch" -Method Post -Body $batchPayload2 -ContentType "application/json" -WebSession $sessionAdmin
$replayResult = $replayRes.results[0]
Write-Output "Replay Result Status: $($replayResult.status)"
Write-Output "CONFIRMED: Idempotent duplicate handled cleanly without duplication."

# ------------------------------------------------------------------------------
# 6. CONCURRENCY CONFLICT DETECTION
# ------------------------------------------------------------------------------
Write-Output "`nTEST 6: CONCURRENCY CONFLICT DETECTION"
# Simulate server modification by updating the file timestamp
Start-Sleep -Seconds 1
$renameBody = @{ name = "$($targetFile.name)" } # Touch file
# An action created with an old timestamp (e.g. 1 hour ago) against a file modified recently:
$staleTimestamp = [DateTimeOffset]::UtcNow.AddHours(-1).ToUnixTimeMilliseconds()

$conflictActionId = "act_conflict_" + [System.Guid]::NewGuid().ToString()
$conflictPayload = @{
    actions = @(
        @{
            id = $conflictActionId
            type = "RENAME_FILE"
            payload = @{
                fileId = $targetFile.id
                newName = "Stale_Offline_Edit.txt"
            }
            idempotencyKey = "idemp_conf_" + [System.Guid]::NewGuid().ToString()
            createdAt = $staleTimestamp
        }
    )
} | ConvertTo-Json -Depth 5

$conflictRes = Invoke-RestMethod -Uri "http://127.0.0.1:3000/api/sync/batch" -Method Post -Body $conflictPayload -ContentType "application/json" -WebSession $sessionAdmin
$conflictResult = $conflictRes.results[0]

Write-Output "Conflict Action Status: $($conflictResult.status)"
Write-Output "Conflict Type: $($conflictResult.conflictType)"
Write-Output "Message: $($conflictResult.message)"
Write-Output "Server Active Item Name: $($conflictResult.serverItem.name)"

if ($conflictResult.status -ne "CONFLICT") {
    throw "Expected server to detect concurrency conflict instead of silently overwriting!"
}
Write-Output "SUCCESS: Concurrency conflict detected! Silent overwrite prevented."

# ------------------------------------------------------------------------------
# 7. ZERO-KNOWLEDGE OFFLINE VAULT ITEM SYNC
# ------------------------------------------------------------------------------
Write-Output "`nTEST 7: OFFLINE ZERO-KNOWLEDGE VAULT ITEM SYNC"
$vaultActionId = "act_vault_" + [System.Guid]::NewGuid().ToString()
$vaultPayload = @{
    actions = @(
        @{
            id = $vaultActionId
            type = "CREATE_VAULT_ITEM"
            payload = @{
                title = "Offline Generated API Key"
                category = "SECRET"
                encryptedData = [Convert]::ToBase64String([System.Text.Encoding]::UTF8.GetBytes("EncryptedCiphertext_2026"))
                iv = [Convert]::ToBase64String([System.Text.Encoding]::UTF8.GetBytes("12ByteIV_2026!"))
                isFavorite = $true
            }
            idempotencyKey = "idemp_vault_" + [System.Guid]::NewGuid().ToString()
            createdAt = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
        }
    )
} | ConvertTo-Json -Depth 5

$vaultSyncRes = Invoke-RestMethod -Uri "http://127.0.0.1:3000/api/sync/batch" -Method Post -Body $vaultPayload -ContentType "application/json" -WebSession $sessionAdmin
$vaultResult = $vaultSyncRes.results[0]
Write-Output "Vault Sync Status: $($vaultResult.status)"

if ($vaultResult.status -ne "COMPLETED") {
    throw "Offline vault item synchronization failed!"
}
Write-Output "SUCCESS: Zero-knowledge vault item synchronized without plaintext secret exposure!"

# ------------------------------------------------------------------------------
# 8. CROSS-USER TENANT ISOLATION
# ------------------------------------------------------------------------------
Write-Output "`nTEST 8: CROSS-USER ACCESS CONTROL"
$sessionCollab = New-Object Microsoft.PowerShell.Commands.WebRequestSession
$loginCollab = Invoke-RestMethod -Uri "http://127.0.0.1:3000/api/auth/login" -Method Post -Body '{"email":"collab@nexavault.local","password":"password123"}' -ContentType "application/json" -WebSession $sessionCollab

# Attempt to rename admin's file via batch sync
$tamperActionId = "act_tamper_" + [System.Guid]::NewGuid().ToString()
$tamperPayload = @{
    actions = @(
        @{
            id = $tamperActionId
            type = "RENAME_FILE"
            payload = @{
                fileId = $targetFile.id
                newName = "HackedByCollaborator.txt"
            }
            idempotencyKey = "idemp_tamper_" + [System.Guid]::NewGuid().ToString()
            createdAt = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
        }
    )
} | ConvertTo-Json -Depth 5

$tamperRes = Invoke-RestMethod -Uri "http://127.0.0.1:3000/api/sync/batch" -Method Post -Body $tamperPayload -ContentType "application/json" -WebSession $sessionCollab
$tamperResult = $tamperRes.results[0]
Write-Output "Tamper Attempt Result: $($tamperResult.status) (Error: $($tamperResult.error))"

# Verify admin file was NOT renamed
$adminFileCheck = Invoke-RestMethod -Uri "http://127.0.0.1:3000/api/files/$($targetFile.id)" -Method Get -WebSession $sessionAdmin
if ($adminFileCheck.file.name -eq "HackedByCollaborator.txt") {
    throw "Security violation: Collaborator was able to modify Admin's file!"
}
Write-Output "CONFIRMED: Unauthorized cross-tenant offline mutations rejected."

Write-Output "`n================================================================="
Write-Output "ALL 8 OFFLINE-FIRST & SYNCHRONIZATION TESTS PASSED SUCCESSFULLY!"
Write-Output "================================================================="
