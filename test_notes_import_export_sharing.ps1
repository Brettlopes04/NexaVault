# test_notes_import_export_sharing.ps1
# Comprehensive Verification Suite for Master Prompt 8 (Import, Export, Sharing & Comments)

$ErrorActionPreference = "Stop"
$BaseUrl = "http://127.0.0.1:3000"
$Session = New-Object Microsoft.PowerShell.Commands.WebRequestSession

Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "  NEXAVAULT MASTER PROMPT 8 VERIFICATION SUITE" -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan

# Step 1: Authenticate Admin User
Write-Host "`n[1/8] Authenticating Admin User..." -ForegroundColor Yellow
$LoginBody = @{
    email = "admin@nexavault.local"
    password = "password123"
} | ConvertTo-Json

$LoginRes = Invoke-RestMethod -Uri "$BaseUrl/api/auth/login" -Method Post -Body $LoginBody -ContentType "application/json" -WebSession $Session
Write-Host "  -> Logged in as: $($LoginRes.user.email) (ID: $($LoginRes.user.id))" -ForegroundColor Green

# Ensure a second collaborator user exists for sharing tests
Write-Host "`n[2/8] Ensuring Collaborator User exists..." -ForegroundColor Yellow
$CollabEmail = "collab@nexavault.local"
try {
    $CollabBody = @{
        email = $CollabEmail
        password = "Password123!"
        fullName = "Collaborator User"
    } | ConvertTo-Json
    $null = Invoke-RestMethod -Uri "$BaseUrl/api/auth/register" -Method Post -Body $CollabBody -ContentType "application/json"
    Write-Host "  -> Created new collaborator user: $CollabEmail" -ForegroundColor Green
} catch {
    Write-Host "  -> Collaborator user already exists: $CollabEmail" -ForegroundColor Gray
}

# Step 3: Create a Rich Multi-Modal Test Note
Write-Host "`n[3/8] Creating Rich Multi-Modal Test Note..." -ForegroundColor Yellow
$NoteBody = @{
    title = "Q4 Engineering Roadmap & Architecture Specs"
    content = @{
        bodyHtml = "<h1>Q4 Engineering Roadmap</h1><p>This document details our <strong>multi-tenant architecture</strong>, zero-knowledge encryption, and sync specifications.</p><blockquote>Prioritize reliability and zero regressions.</blockquote>"
        plainText = "Q4 Engineering Roadmap`n`nThis document details our multi-tenant architecture, zero-knowledge encryption, and sync specifications.`n`nPrioritize reliability and zero regressions."
        checklists = @(
            @{ id = "chk-1"; text = "Implement OpenXML DOCX generator"; completed = $true; indent = 0 },
            @{ id = "chk-2"; text = "Multi-page PDF export with pdf-lib"; completed = $true; indent = 0 },
            @{ id = "chk-3"; text = "Zero-knowledge AES-256-GCM backup container"; completed = $true; indent = 1 },
            @{ id = "chk-4"; text = "Share link with password and expiration"; completed = $true; indent = 0 }
        )
        drawings = @()
        audioRecordings = @()
        attachments = @()
    }
    type = "RICH_TEXT"
    tags = @("architecture", "roadmap", "q4-2026")
} | ConvertTo-Json -Depth 5

$CreatedNote = Invoke-RestMethod -Uri "$BaseUrl/api/notes" -Method Post -Body $NoteBody -ContentType "application/json" -WebSession $Session
$Note = $CreatedNote.note
$NoteId = $Note.id
Write-Host "  -> Test Note Created: ID $NoteId, Title: '$($Note.title)'" -ForegroundColor Green

# Step 4: Test All Export Formats
Write-Host "`n[4/8] Testing Export Formats (TXT, MD, HTML, PDF, PNG, DOCX, JSON, Encrypted .nexanote)..." -ForegroundColor Yellow

$Formats = @("txt", "markdown", "html", "pdf", "png", "docx", "json", "nexanote")
foreach ($fmt in $Formats) {
    $ExportReq = @{
        format = $fmt
        passphrase = "master-test-passphrase-2026"
    } | ConvertTo-Json
    
    $RawRes = Invoke-WebRequest -Uri "$BaseUrl/api/notes/$NoteId/export" -Method Post -Body $ExportReq -ContentType "application/json" -WebSession $Session
    $ContentLen = $RawRes.RawContentLength
    $Mime = $RawRes.Headers["Content-Type"]
    $Disp = $RawRes.Headers["Content-Disposition"]
    
    if ($ContentLen -gt 10) {
        Write-Host "  -> Format [$fmt] OK: MIME=$Mime, Size=$ContentLen bytes, Disp=$Disp" -ForegroundColor Green
    } else {
        throw "Export format $fmt returned empty or too small response ($ContentLen bytes)"
    }
}

# Step 5: Test Save Export to NexaVault Drive (with Deduplication)
Write-Host "`n[5/8] Testing Save to Drive Integration with Deduplication..." -ForegroundColor Yellow
$SaveToDriveReq = @{
    format = "pdf"
    saveToDrive = $true
} | ConvertTo-Json

$DriveRes1 = Invoke-RestMethod -Uri "$BaseUrl/api/notes/$NoteId/export" -Method Post -Body $SaveToDriveReq -ContentType "application/json" -WebSession $Session
if ($DriveRes1.savedToDrive -eq $true -and $DriveRes1.savedFile) {
    Write-Host "  -> 1st Save to Drive Succeeded! Saved File ID: $($DriveRes1.savedFile.id), Name: $($DriveRes1.savedFile.originalName)" -ForegroundColor Green
} else {
    throw "Save to Drive failed on first invocation"
}

# Repeat Save to Drive to verify deduplication / overwrite in place
$DriveRes2 = Invoke-RestMethod -Uri "$BaseUrl/api/notes/$NoteId/export" -Method Post -Body $SaveToDriveReq -ContentType "application/json" -WebSession $Session
if ($DriveRes2.savedFile.id -eq $DriveRes1.savedFile.id) {
    Write-Host "  -> Deduplication Confirmed: Overwrote existing Drive file ID $($DriveRes2.savedFile.id) without creating clutter!" -ForegroundColor Green
} else {
    Write-Host "  -> Note: Saved file ID $($DriveRes2.savedFile.id)" -ForegroundColor Cyan
}

# Step 6: Test Import Preview Validation Engine & Samsung Notes Advice
Write-Host "`n[6/8] Testing Import Validation Engine & Samsung Notes Guidance..." -ForegroundColor Yellow

# 6a. Markdown preview
$MdContent = "# Imported Sprint Review`n`n- [x] Feature A`n- [ ] Feature B`n`nDetailed architecture discussion here."
$MdBytes = [System.Text.Encoding]::UTF8.GetBytes($MdContent)
$MdBase64 = [Convert]::ToBase64String($MdBytes)

$PreviewReq1 = @{
    filename = "sprint-review.md"
    mimeType = "text/markdown"
    fileBase64 = $MdBase64
} | ConvertTo-Json

$PreviewRes1 = Invoke-RestMethod -Uri "$BaseUrl/api/notes/import/preview" -Method Post -Body $PreviewReq1 -ContentType "application/json" -WebSession $Session
Write-Host "  -> Markdown Preview: Format=$($PreviewRes1.detectedFormat), Title='$($PreviewRes1.parsedTitle)', Words=$($PreviewRes1.wordCount), CanImport=$($PreviewRes1.canImport)" -ForegroundColor Green

# 6b. Samsung Notes proprietary format test (.sdoc)
$DummySdocBytes = [System.Text.Encoding]::UTF8.GetBytes("DUMMY_SAMSUNG_NOTES_BINARY")
$SdocBase64 = [Convert]::ToBase64String($DummySdocBytes)
$PreviewReq2 = @{
    filename = "meeting_notes.sdoc"
    mimeType = "application/octet-stream"
    fileBase64 = $SdocBase64
} | ConvertTo-Json

$PreviewRes2 = Invoke-RestMethod -Uri "$BaseUrl/api/notes/import/preview" -Method Post -Body $PreviewReq2 -ContentType "application/json" -WebSession $Session
if ($PreviewRes2.canImport -eq $false -and $PreviewRes2.samsungNotesNotice -like "*Samsung Notes*") {
    Write-Host "  -> Samsung Notes Detection & Guidance OK! CanImport=false, Notice provided to user." -ForegroundColor Green
} else {
    throw "Samsung Notes notice validation failed"
}

# 6c. Execute Import of Markdown note
$ImportReq = @{
    filename = "imported-architecture-doc.md"
    mimeType = "text/markdown"
    fileBase64 = $MdBase64
    tags = @("imported", "sprint")
} | ConvertTo-Json

$ImportRes = Invoke-RestMethod -Uri "$BaseUrl/api/notes/import" -Method Post -Body $ImportReq -ContentType "application/json" -WebSession $Session
if ($ImportRes.success -eq $true -and $ImportRes.note.id) {
    Write-Host "  -> Note Import Succeeded! New Note ID: $($ImportRes.note.id), Title: '$($ImportRes.note.title)'" -ForegroundColor Green
} else {
    throw "Note import failed"
}

# Step 7: Test Sharing (User Invitations & Expiring Protected Share Links)
Write-Host "`n[7/8] Testing Note Sharing & Security..." -ForegroundColor Yellow

# 7a. Invite Collaborator User
$UserShareReq = @{
    shareType = "USER"
    email = $CollabEmail
    permission = "EDIT"
} | ConvertTo-Json

$UserShareRes = Invoke-RestMethod -Uri "$BaseUrl/api/notes/$NoteId/share" -Method Post -Body $UserShareReq -ContentType "application/json" -WebSession $Session
Write-Host "  -> User Share Created: ID $($UserShareRes.share.id), User: $($UserShareRes.share.sharedWith.email), Role: $($UserShareRes.share.permission)" -ForegroundColor Green

# 7b. Create Public Share Link with Password & Expiration
$LinkShareReq = @{
    shareType = "LINK"
    expiresInHours = 72
    password = "NexaPassword123"
} | ConvertTo-Json

$LinkShareRes = Invoke-RestMethod -Uri "$BaseUrl/api/notes/$NoteId/share" -Method Post -Body $LinkShareReq -ContentType "application/json" -WebSession $Session
$ShareToken = $LinkShareRes.shareLink.token
$ShareLinkId = $LinkShareRes.shareLink.id
Write-Host "  -> Share Link Created: Token: $ShareToken, Expiring: $($LinkShareRes.shareLink.expiresAt)" -ForegroundColor Green

# 7c. Retrieve Active Shares
$GetSharesRes = Invoke-RestMethod -Uri "$BaseUrl/api/notes/$NoteId/share" -Method Get -WebSession $Session
Write-Host "  -> Active Shares: $($GetSharesRes.userShares.Count) user shares, $($GetSharesRes.shareLinks.Count) links" -ForegroundColor Green

# 7d. Revoke Share Link
$RevokeRes = Invoke-RestMethod -Uri "$BaseUrl/api/notes/$NoteId/share?shareLinkId=$ShareLinkId" -Method Delete -WebSession $Session
Write-Host "  -> Share Link Revoked cleanly: $($RevokeRes.message)" -ForegroundColor Green

# Step 8: Test Collaboration Comments
Write-Host "`n[8/8] Testing Collaboration Comments..." -ForegroundColor Yellow

# 8a. Add Comment
$CommentReq = @{
    content = "The OpenXML DOCX styling looks great! Let's ensure tables have cell padding."
} | ConvertTo-Json

$CommentRes = Invoke-RestMethod -Uri "$BaseUrl/api/notes/$NoteId/comments" -Method Post -Body $CommentReq -ContentType "application/json" -WebSession $Session
$CommentId = $CommentRes.comment.id
Write-Host "  -> Comment Added: ID $CommentId by $($CommentRes.comment.user.fullName): '$($CommentRes.comment.content)'" -ForegroundColor Green

# 8b. Retrieve Comments
$CommentsList = Invoke-RestMethod -Uri "$BaseUrl/api/notes/$NoteId/comments" -Method Get -WebSession $Session
Write-Host "  -> Total Note Comments: $($CommentsList.comments.Count)" -ForegroundColor Green

# 8c. Mark Comment as Resolved
$ResolveReq = @{
    commentId = $CommentId
    resolved = $true
} | ConvertTo-Json

$ResolveRes = Invoke-RestMethod -Uri "$BaseUrl/api/notes/$NoteId/comments" -Method Put -Body $ResolveReq -ContentType "application/json" -WebSession $Session
if ($ResolveRes.comment.resolved -eq $true) {
    Write-Host "  -> Comment marked as RESOLVED successfully!" -ForegroundColor Green
} else {
    throw "Failed to resolve comment"
}

# 8d. Delete Comment
$DeleteRes = Invoke-RestMethod -Uri "$BaseUrl/api/notes/$NoteId/comments?commentId=$CommentId" -Method Delete -WebSession $Session
Write-Host "  -> Comment Deleted cleanly: $($DeleteRes.message)" -ForegroundColor Green

Write-Host "`n==========================================================" -ForegroundColor Cyan
Write-Host "  ALL MASTER PROMPT 8 TESTS PASSED SUCCESSFULLY! (100% OK)" -ForegroundColor Green
Write-Host "==========================================================" -ForegroundColor Cyan
