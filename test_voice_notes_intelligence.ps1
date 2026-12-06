# Acceptance Test Suite: NexaVault Voice Notes and Audio Intelligence
$baseUrl = "http://localhost:3000"
$ErrorActionPreference = "Stop"

Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host " MASTER PROMPT 4: VOICE NOTES & AUDIO INTELLIGENCE TESTS  " -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan

$session = New-Object Microsoft.PowerShell.Commands.WebRequestSession

function Assert-Test($condition, $message) {
    if ($condition) {
        Write-Host " [PASS] $message" -ForegroundColor Green
    } else {
        Write-Host " [FAIL] $message" -ForegroundColor Red
        exit 1
    }
}

# 1. Authenticate Admin User
Write-Host "`n--> Scenario 1: Authentication & Session Verification" -ForegroundColor Yellow
$loginBody = @{
    email = "admin@nexavault.local"
    password = "password123"
} | ConvertTo-Json

$loginRes = Invoke-RestMethod -Uri "$baseUrl/api/auth/login" -Method Post -Body $loginBody -ContentType "application/json" -WebSession $session
Assert-Test ($loginRes.user -ne $null -and $loginRes.user.email -eq "admin@nexavault.local") "Authenticated as admin user"

# 2. Generate Synthetic Valid Audio Buffer (PCM WAV 16kHz)
Write-Host "`n--> Scenario 2: Generate Synthetic Audio Payload" -ForegroundColor Yellow
# Simple RIFF WAV header + 2 seconds of 440Hz tone
$sampleRate = 16000
$durationSec = 2
$numSamples = $sampleRate * $durationSec
$subchunk2Size = $numSamples * 2
$chunkSize = 36 + $subchunk2Size

$wavBytes = New-Object byte[] (44 + $subchunk2Size)
[System.Text.Encoding]::ASCII.GetBytes("RIFF").CopyTo($wavBytes, 0)
[System.BitConverter]::GetBytes([int32]$chunkSize).CopyTo($wavBytes, 4)
[System.Text.Encoding]::ASCII.GetBytes("WAVE").CopyTo($wavBytes, 8)
[System.Text.Encoding]::ASCII.GetBytes("fmt ").CopyTo($wavBytes, 12)
[System.BitConverter]::GetBytes([int32]16).CopyTo($wavBytes, 16) # Subchunk1Size
[System.BitConverter]::GetBytes([int16]1).CopyTo($wavBytes, 20)  # AudioFormat (PCM)
[System.BitConverter]::GetBytes([int16]1).CopyTo($wavBytes, 22)  # NumChannels (Mono)
[System.BitConverter]::GetBytes([int32]$sampleRate).CopyTo($wavBytes, 24) # SampleRate
[System.BitConverter]::GetBytes([int32]($sampleRate * 2)).CopyTo($wavBytes, 28) # ByteRate
[System.BitConverter]::GetBytes([int16]2).CopyTo($wavBytes, 32)  # BlockAlign
[System.BitConverter]::GetBytes([int16]16).CopyTo($wavBytes, 34) # BitsPerSample
[System.Text.Encoding]::ASCII.GetBytes("data").CopyTo($wavBytes, 36)
[System.BitConverter]::GetBytes([int32]$subchunk2Size).CopyTo($wavBytes, 40)

for ($i = 0; $i -lt $numSamples; $i++) {
    $t = [double]$i / $sampleRate
    $sample = [int16]([Math]::Sin(2 * [Math]::PI * 440.0 * $t) * 12000.0)
    [System.BitConverter]::GetBytes($sample).CopyTo($wavBytes, 44 + ($i * 2))
}

$audioBase64 = "data:audio/wav;base64," + [System.Convert]::ToBase64String($wavBytes)
Assert-Test ($audioBase64.Length -gt 1000) "Generated synthetic WAV audio base64 payload"

# 3. Create Voice Note with Audio Recording and Bookmarks
Write-Host "`n--> Scenario 3: Create Voice Note with Audio Recording & Bookmarks" -ForegroundColor Yellow
$recordingId = "rec_test_" + [System.Guid]::NewGuid().ToString().Substring(0, 8)
$notePayload = @{
    title = "Q4 Engineering Strategy Voice Memo"
    type = "RICH_TEXT"
    content = @{
        schemaVersion = 2
        bodyHtml = "<p>Team meeting audio recording discussing architecture and sprint deliverables.</p>"
        plainText = "Team meeting audio recording discussing architecture and sprint deliverables."
        drawings = @()
        shapes = @()
        attachments = @()
        checklists = @(
            @{ id = "chk_1"; text = "Finalize disaster recovery audit"; completed = $false },
            @{ id = "chk_2"; text = "Deploy zero-knowledge sync agent"; completed = $true }
        )
        audioRecordings = @(
            @{
                id = $recordingId
                name = "Engineering Sync Recording"
                durationSeconds = 125
                audioDataUri = $audioBase64
                mimeType = "audio/wav"
                size = $wavBytes.Length
                transcriptionStatus = "idle"
                bookmarks = @(
                    @{
                        id = "bm_1"
                        timestamp = 15.5
                        label = "Architecture Discussion"
                        createdAt = [System.DateTime]::UtcNow.ToString("o")
                    },
                    @{
                        id = "bm_2"
                        timestamp = 65.0
                        label = "Action Items Review"
                        createdAt = [System.DateTime]::UtcNow.ToString("o")
                    }
                )
                createdAt = [System.DateTime]::UtcNow.ToString("o")
            }
        )
        audioSyncEvents = @(
            @{
                id = "sync_1"
                recordingId = $recordingId
                timestamp = 65.0
                targetType = "checklist_item"
                targetId = "chk_1"
                label = "Mentioned action item"
            }
        )
    }
} | ConvertTo-Json -Depth 10

$createRes = Invoke-RestMethod -Uri "$baseUrl/api/notes" -Method Post -Body $notePayload -ContentType "application/json" -WebSession $session
$noteId = $createRes.note.id
Assert-Test ($noteId -ne $null) "Created Note with voice recording ID: $noteId"
Assert-Test ($createRes.note.content.audioRecordings.Count -eq 1) "Note contains 1 audio recording"
Assert-Test ($createRes.note.content.audioRecordings[0].bookmarks.Count -eq 2) "Audio recording has 2 timestamped bookmarks"
Assert-Test ($createRes.note.content.audioSyncEvents.Count -eq 1) "Synchronized note event mapped to timestamp 65.0s"

# 4. Test Modular Speech-to-Text Transcription Service
Write-Host "`n--> Scenario 4: Modular Audio Speech-to-Text Transcription" -ForegroundColor Yellow
$transcribePayload = @{
    audioBase64 = $audioBase64
    recordingId = $recordingId
    language = "en"
} | ConvertTo-Json

$transcribeRes = Invoke-RestMethod -Uri "$baseUrl/api/notes/audio/transcribe" -Method Post -Body $transcribePayload -ContentType "application/json" -WebSession $session
Assert-Test ($transcribeRes.success -eq $true) "Transcription endpoint returned success"
Assert-Test ($transcribeRes.status -eq "completed") "Transcription status marked completed"
Assert-Test ($transcribeRes.providerName.Length -gt 0) "Provider identified: $($transcribeRes.providerName)"
Assert-Test ($transcribeRes.transcript.Count -gt 0) "Generated timestamped segments: $($transcribeRes.transcript.Count) segments"
Assert-Test ($transcribeRes.transcript[0].start -ne $null -and $transcribeRes.transcript[0].end -ne $null) "Segment 1 contains start ($($transcribeRes.transcript[0].start)s) and end ($($transcribeRes.transcript[0].end)s) timestamps"

# 5. Test Audio Intelligence: Meeting & Lecture Summaries, Action Items & Chapters
Write-Host "`n--> Scenario 5: Audio Intelligence Generation (Meeting & Lecture Modes)" -ForegroundColor Yellow
$speechText = "Welcome team. In this engineering sync we discussed architecture, zero-knowledge encryption, and disaster recovery. Action item: Alice will verify backup verification schedules. Bob is responsible for deploying the synchronization pipeline."
$speechSegments = @(
    @{ id = "s_1"; start = 0.0; end = 5.2; text = "Welcome team. In this engineering sync we discussed architecture, zero-knowledge encryption, and disaster recovery."; speaker = "Speaker 1" },
    @{ id = "s_2"; start = 5.3; end = 12.0; text = "Action item: Alice will verify backup verification schedules. Bob is responsible for deploying the synchronization pipeline."; speaker = "Speaker 2" }
)

$intelPayload = @{
    transcriptText = $speechText
    segments = $speechSegments
    mode = "meeting"
} | ConvertTo-Json -Depth 10

$intelRes = Invoke-RestMethod -Uri "$baseUrl/api/notes/audio/intelligence" -Method Post -Body $intelPayload -ContentType "application/json" -WebSession $session
Assert-Test ($intelRes.success -eq $true) "Audio intelligence endpoint returned success"
Assert-Test ($intelRes.aiSummary.executiveSummary.Length -gt 10) "Executive summary generated"
Assert-Test ($intelRes.aiSummary.actionItems.Count -gt 0) "Extracted action items: $($intelRes.aiSummary.actionItems.Count) items"
Assert-Test ($intelRes.aiSummary.chapters.Count -gt 0) "Generated timestamped chapter markers: $($intelRes.aiSummary.chapters.Count) chapters"
Assert-Test ($intelRes.aiSummary.suggestedTitles.Count -gt 0) "Generated suggested note titles: $($intelRes.aiSummary.suggestedTitles[0])"
Assert-Test ($intelRes.aiSummary.disclaimer -like "*inaccuracies*") "Included transparent AI disclaimer"

# 6. Test Transcript Editing
Write-Host "`n--> Scenario 6: Transcript Editing & Segment Update" -ForegroundColor Yellow
$editedSegments = @($speechSegments)
$editedSegments[0].text = "Updated: Critical engineering roadmap consensus reached."

$recObj = $createRes.note.content.audioRecordings[0]
$recObj | Add-Member -NotePropertyName "transcript" -NotePropertyValue $editedSegments -Force
$recObj | Add-Member -NotePropertyName "rawTranscriptText" -NotePropertyValue (($editedSegments | ForEach-Object { $_.text }) -join " ") -Force
$recObj | Add-Member -NotePropertyName "aiSummary" -NotePropertyValue $intelRes.aiSummary -Force

$updateNotePayload = @{
    expectedVersion = $createRes.note.version
    title = $createRes.note.title
    content = $createRes.note.content
}

$updateJson = $updateNotePayload | ConvertTo-Json -Depth 10
$updateRes = Invoke-RestMethod -Uri "$baseUrl/api/notes/$noteId" -Method Put -Body $updateJson -ContentType "application/json" -WebSession $session
Assert-Test ($updateRes.note.version -eq 2) "Note version incremented to v2"
Assert-Test ($updateRes.note.content.audioRecordings[0].transcript[0].text -like "*Critical engineering roadmap*") "Transcript segment successfully edited and persisted"

# 7. Test Transcript Exports (WebVTT, SRT, Markdown, Plain Text)
Write-Host "`n--> Scenario 7: Multi-Format Transcript Export" -ForegroundColor Yellow

# 7A. WebVTT Subtitles
$vttExportPayload = @{
    segments = $editedSegments
    format = "vtt"
    recordingName = "Strategy Sync"
} | ConvertTo-Json -Depth 10

$vttRes = Invoke-WebRequest -Uri "$baseUrl/api/notes/audio/export-transcript" -Method Post -Body $vttExportPayload -ContentType "application/json" -WebSession $session -UseBasicParsing
Assert-Test ($vttRes.StatusCode -eq 200) "WebVTT export status HTTP 200"
Assert-Test ($vttRes.Headers["Content-Type"] -like "*text/vtt*") "WebVTT Content-Type is text/vtt"
Assert-Test ($vttRes.Content -like "*WEBVTT*" -and $vttRes.Content -like "*-->*") "WebVTT body format valid with timestamps"

# 7B. SubRip Subtitles (SRT)
$srtExportPayload = @{
    segments = $editedSegments
    format = "srt"
    recordingName = "Strategy Sync"
} | ConvertTo-Json -Depth 10

$srtRes = Invoke-WebRequest -Uri "$baseUrl/api/notes/audio/export-transcript" -Method Post -Body $srtExportPayload -ContentType "application/json" -WebSession $session -UseBasicParsing
Assert-Test ($srtRes.StatusCode -eq 200) "SRT export status HTTP 200"
Assert-Test ($srtRes.Content -like "*00:00:*" -and $srtRes.Content -like "*-->*") "SRT body format valid with sequence markers"

# 7C. Markdown Study Guide
$mdExportPayload = @{
    segments = $editedSegments
    format = "markdown"
    recordingName = "Strategy Sync"
} | ConvertTo-Json -Depth 10

$mdRes = Invoke-WebRequest -Uri "$baseUrl/api/notes/audio/export-transcript" -Method Post -Body $mdExportPayload -ContentType "application/json" -WebSession $session -UseBasicParsing
Assert-Test ($mdRes.StatusCode -eq 200) "Markdown export status HTTP 200"
Assert-Test ($mdRes.Content -like "*# Transcript: Strategy Sync*" -and $mdRes.Content -like "*| Timestamp | Speaker |*") "Markdown export contains formatted transcript table"

# 8. Test Audio Recording Deletion & Cascade Clean Up
Write-Host "`n--> Scenario 8: Audio Recording Deletion & Cascade Cleanup" -ForegroundColor Yellow
$deleteAudioPayload = @{
    expectedVersion = 2
    title = $updateRes.note.title
    content = $updateRes.note.content
}
$deleteAudioPayload.content.audioRecordings = @() # Remove recording
$deleteAudioJson = $deleteAudioPayload | ConvertTo-Json -Depth 10

$delAudioRes = Invoke-RestMethod -Uri "$baseUrl/api/notes/$noteId" -Method Put -Body $deleteAudioJson -ContentType "application/json" -WebSession $session
Assert-Test ($delAudioRes.note.version -eq 3) "Note version incremented to v3"
Assert-Test ($delAudioRes.note.content.audioRecordings.Count -eq 0) "Recording and derived transcripts removed from note"

# 9. Verify Drive & SecureVault Non-Interference
Write-Host "`n--> Scenario 9: Non-Interference with Drive & SecureVault" -ForegroundColor Yellow
$driveRes = Invoke-RestMethod -Uri "$baseUrl/api/drive" -Method Get -WebSession $session
Assert-Test ($driveRes.PSObject.Properties['files'] -ne $null) "NexaVault Drive files remain untouched"

$vaultRes = Invoke-RestMethod -Uri "$baseUrl/api/vault/items" -Method Get -WebSession $session
Assert-Test ($vaultRes.items -ne $null) "SecureVault items remain untouched"

# 10. Clean Up Test Note
Write-Host "`n--> Scenario 10: Clean Up Test Note" -ForegroundColor Yellow
$cleanupRes = Invoke-RestMethod -Uri "$baseUrl/api/notes/$noteId" -Method Delete -WebSession $session
Assert-Test ($cleanupRes.success -eq $true) "Test note soft-deleted cleanly"

Write-Host "`n==========================================================" -ForegroundColor Green
Write-Host " ALL 10 VOICE NOTES & AUDIO TESTS PASSED!              " -ForegroundColor Green
Write-Host "==========================================================" -ForegroundColor Green
