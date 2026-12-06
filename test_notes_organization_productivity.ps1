# ==============================================================================
# NexaVault Master Prompt 6: Organization & Productivity Verification Suite
# Tests: Nested folders, circular hierarchy prevention, bulk tagging/moving,
# 15 templates, custom templates, page styles, checklists, sticky notes, reminders.
# ==============================================================================
$ErrorActionPreference = "Stop"
$BaseUrl = "http://localhost:3000"

Write-Host "============================================================" -ForegroundColor Cyan
Write-Host "  NEXAVAULT MASTER PROMPT 6: ORGANIZATION & PRODUCTIVITY   " -ForegroundColor Cyan
Write-Host "============================================================" -ForegroundColor Cyan

$session = New-Object Microsoft.PowerShell.Commands.WebRequestSession

function Assert-Test($condition, $message) {
    if ($condition) {
        Write-Host "  [PASS] $message" -ForegroundColor Green
    } else {
        Write-Host "  [FAIL] $message" -ForegroundColor Red
        throw "Assertion failed: $message"
    }
}

# --- SCENARIO 1: AUTHENTICATION ---
Write-Host "`n--> Scenario 1: Authentication & Session Verification" -ForegroundColor Yellow
$loginPayload = @{
    email    = "admin@nexavault.local"
    password = "password123"
} | ConvertTo-Json

$loginRes = Invoke-RestMethod -Uri "$BaseUrl/api/auth/login" `
    -Method Post `
    -Body $loginPayload `
    -ContentType "application/json" `
    -WebSession $session

Assert-Test ($loginRes.user.email -eq "admin@nexavault.local") "Authenticated as admin user"

# --- SCENARIO 2: NESTED FOLDERS & CIRCULAR HIERARCHY PREVENTION ---
Write-Host "`n--> Scenario 2: Nested Subfolders & Server-Side Cycle Prevention" -ForegroundColor Yellow

# 1. Create Parent Folder
$parentRes = Invoke-RestMethod -Uri "$BaseUrl/api/notes/folders" `
    -Method Post `
    -Body (@{ name = "Engineering Core"; color = "#6366f1" } | ConvertTo-Json) `
    -ContentType "application/json" `
    -WebSession $session
$parentId = $parentRes.folder.id
Assert-Test ($parentId -ne $null) "Created parent folder 'Engineering Core'"

# 2. Create Child Folder
$childRes = Invoke-RestMethod -Uri "$BaseUrl/api/notes/folders" `
    -Method Post `
    -Body (@{ name = "Frontend Subsystem"; color = "#10b981"; parentId = $parentId } | ConvertTo-Json) `
    -ContentType "application/json" `
    -WebSession $session
$childId = $childRes.folder.id
Assert-Test ($childRes.folder.parentId -eq $parentId) "Created child folder 'Frontend Subsystem' with parentId"

# 3. Create Grandchild Folder
$grandchildRes = Invoke-RestMethod -Uri "$BaseUrl/api/notes/folders" `
    -Method Post `
    -Body (@{ name = "UI Primitives"; color = "#f59e0b"; parentId = $childId } | ConvertTo-Json) `
    -ContentType "application/json" `
    -WebSession $session
$grandchildId = $grandchildRes.folder.id
Assert-Test ($grandchildRes.folder.parentId -eq $childId) "Created grandchild folder 'UI Primitives'"

# 4. Attempt Self-Parenting (folder parentId = folder id) -> Must fail with HTTP 400
try {
    Invoke-RestMethod -Uri "$BaseUrl/api/notes/folders" `
        -Method Put `
        -Body (@{ folderId = $parentId; parentId = $parentId } | ConvertTo-Json) `
        -ContentType "application/json" `
        -WebSession $session
    throw "Expected failure for self-parenting, but request succeeded!"
} catch {
    Assert-Test ($_.Exception.Response.StatusCode.value__ -eq 400) "Self-parenting correctly rejected with HTTP 400"
}

# 5. Attempt Circular Move (move parent 'Engineering Core' into grandchild 'UI Primitives') -> Must fail with HTTP 400
try {
    Invoke-RestMethod -Uri "$BaseUrl/api/notes/folders" `
        -Method Put `
        -Body (@{ folderId = $parentId; parentId = $grandchildId } | ConvertTo-Json) `
        -ContentType "application/json" `
        -WebSession $session
    throw "Expected failure for circular hierarchy, but request succeeded!"
} catch {
    Assert-Test ($_.Exception.Response.StatusCode.value__ -eq 400) "Circular hierarchy move correctly intercepted and rejected with HTTP 400"
}

# --- SCENARIO 3: BULK MOVE & BULK TAGGING ---
Write-Host "`n--> Scenario 3: Bulk Tagging, Untagging, and Moving Notes" -ForegroundColor Yellow

# Create 2 test notes
$n1 = Invoke-RestMethod -Uri "$BaseUrl/api/notes" `
    -Method Post `
    -Body (@{ title = "Sprint Goal A"; content = @{ schemaVersion = 2; bodyHtml = "<p>A</p>"; plainText = "A"; drawings = @(); audioRecordings = @(); attachments = @(); checklists = @() } } | ConvertTo-Json -Depth 4) `
    -ContentType "application/json" `
    -WebSession $session

$n2 = Invoke-RestMethod -Uri "$BaseUrl/api/notes" `
    -Method Post `
    -Body (@{ title = "Sprint Goal B"; content = @{ schemaVersion = 2; bodyHtml = "<p>B</p>"; plainText = "B"; drawings = @(); audioRecordings = @(); attachments = @(); checklists = @() } } | ConvertTo-Json -Depth 4) `
    -ContentType "application/json" `
    -WebSession $session

$noteIds = @($n1.note.id, $n2.note.id)

# 1. Bulk Tag
$tagRes = Invoke-RestMethod -Uri "$BaseUrl/api/notes/bulk" `
    -Method Post `
    -Body (@{ action = "tag"; noteIds = $noteIds; tags = @("sprint-q4", "critical") } | ConvertTo-Json) `
    -ContentType "application/json" `
    -WebSession $session
Assert-Test ($tagRes.success -eq $true) "Bulk tagged 2 notes with ['sprint-q4', 'critical']"

# 2. Verify tags on Note 1
$checkN1 = Invoke-RestMethod -Uri "$BaseUrl/api/notes/$($n1.note.id)" -Method Get -WebSession $session
Assert-Test ($checkN1.note.tags -contains "sprint-q4" -and $checkN1.note.tags -contains "critical") "Note 1 received both tags"

# 3. Bulk Untag "critical"
$untagRes = Invoke-RestMethod -Uri "$BaseUrl/api/notes/bulk" `
    -Method Post `
    -Body (@{ action = "untag"; noteIds = $noteIds; tags = @("critical") } | ConvertTo-Json) `
    -ContentType "application/json" `
    -WebSession $session
Assert-Test ($untagRes.success -eq $true) "Bulk untagged 'critical'"

$checkN1After = Invoke-RestMethod -Uri "$BaseUrl/api/notes/$($n1.note.id)" -Method Get -WebSession $session
Assert-Test ($checkN1After.note.tags -contains "sprint-q4" -and -not ($checkN1After.note.tags -contains "critical")) "Tag 'critical' successfully removed while 'sprint-q4' preserved"

# 4. Bulk Move into Child Folder
$moveRes = Invoke-RestMethod -Uri "$BaseUrl/api/notes/bulk" `
    -Method Post `
    -Body (@{ action = "move"; noteIds = $noteIds; targetFolderId = $childId } | ConvertTo-Json) `
    -ContentType "application/json" `
    -WebSession $session
Assert-Test ($moveRes.success -eq $true) "Bulk moved notes into 'Frontend Subsystem' folder"

# --- SCENARIO 4: ALL 15 BUILT-IN TEMPLATES VERIFICATION ---
Write-Host "`n--> Scenario 4: 15 Built-In Templates Retrieval" -ForegroundColor Yellow
$tplRes = Invoke-RestMethod -Uri "$BaseUrl/api/notes/templates" -Method Get -WebSession $session
$templates = $tplRes.templates

$expectedTemplates = @(
    "meeting_minutes", "daily_journal", "weekly_planning", "project_planning",
    "lecture_notes", "study_notes", "research_notes", "shopping_lists",
    "travel_planning", "personal_reflections", "work_logs", "checklists",
    "blank_lined", "grid_paper", "dotted_paper"
)

Assert-Test ($templates.Length -ge 15) "Retrieved $($templates.Length) templates (>= 15)"

foreach ($exp in $expectedTemplates) {
    $found = $templates | Where-Object { $_.id -eq $exp }
    Assert-Test ($found -ne $null) "Verified built-in template '$exp' exists"
}

# --- SCENARIO 5: CUSTOM TEMPLATES LIFECYCLE ---
Write-Host "`n--> Scenario 5: Custom Templates CRUD & Duplication" -ForegroundColor Yellow

# 1. Create Custom Template
$customTplPayload = @{
    name        = "Security Incident Postmortem"
    description = "Root cause analysis, timeline, and remediation plan"
    category    = "Productivity"
    content     = @{
        schemaVersion = 2
        bodyHtml      = "<h2>Incident Postmortem</h2><p>Summary of incident timeline and root causes.</p>"
        plainText     = "Incident Postmortem"
        drawings      = @()
        audioRecordings = @()
        attachments   = @()
        checklists    = @()
    }
    style       = @{ paperBackground = "lined" }
} | ConvertTo-Json -Depth 5

$createTplRes = Invoke-RestMethod -Uri "$BaseUrl/api/notes/templates" `
    -Method Post `
    -Body $customTplPayload `
    -ContentType "application/json" `
    -WebSession $session

$customTplId = $createTplRes.template.id
Assert-Test ($customTplId -ne $null -and $createTplRes.template.name -eq "Security Incident Postmortem") "Created custom template 'Security Incident Postmortem'"

# 2. Duplicate Custom Template
$dupTplRes = Invoke-RestMethod -Uri "$BaseUrl/api/notes/templates" `
    -Method Post `
    -Body (@{ action = "duplicate"; templateId = $customTplId } | ConvertTo-Json) `
    -ContentType "application/json" `
    -WebSession $session
$dupTplId = $dupTplRes.template.id
Assert-Test ($dupTplRes.template.name -match "\(Copy\)") "Duplicated custom template successfully: '$($dupTplRes.template.name)'"

# 3. Edit Custom Template
$editTplRes = Invoke-RestMethod -Uri "$BaseUrl/api/notes/templates" `
    -Method Put `
    -Body (@{ id = $customTplId; description = "Updated description with postmortem SLA instructions" } | ConvertTo-Json) `
    -ContentType "application/json" `
    -WebSession $session
Assert-Test ($editTplRes.template.description -match "SLA instructions") "Updated custom template description"

# 4. Clean up Duplicated Template
$delDupRes = Invoke-RestMethod -Uri "$BaseUrl/api/notes/templates?id=$dupTplId" -Method Delete -WebSession $session
Assert-Test ($delDupRes.success -eq $true) "Deleted duplicated custom template"

# --- SCENARIO 6: NOTE CREATION FROM TEMPLATE & PAGE STYLES ---
Write-Host "`n--> Scenario 6: Note Creation from Template & Background Styles" -ForegroundColor Yellow

$gridNotePayload = @{
    title      = "Engineering Calculation Draft"
    templateId = "grid_paper"
    color      = "blue"
    content    = @{
        schemaVersion = 2
        bodyHtml      = "<h2>Calculations</h2><p>Formulas for zero-knowledge key derivations.</p>"
        plainText     = "Calculations for zero-knowledge derivations."
        style         = @{
            paperBackground = "grid"
            paperColor      = "#0f172a"
            margins         = "wide"
            fontSize        = "lg"
            lineSpacing     = "relaxed"
            thumbnailMode   = "preview"
        }
        drawings      = @()
        audioRecordings = @()
        attachments   = @()
        checklists    = @()
    }
} | ConvertTo-Json -Depth 5

$gridNoteRes = Invoke-RestMethod -Uri "$BaseUrl/api/notes" `
    -Method Post `
    -Body $gridNotePayload `
    -ContentType "application/json" `
    -WebSession $session

$gridNoteId = $gridNoteRes.note.id
Assert-Test ($gridNoteRes.note.content.style.paperBackground -eq "grid") "Note created with 'grid' paper background style"
Assert-Test ($gridNoteRes.note.content.style.margins -eq "wide") "Note created with 'wide' margins"

# --- SCENARIO 7: INTERACTIVE CHECKLISTS & INDENTATION ---
Write-Host "`n--> Scenario 7: Interactive Checklists, Indentation & Progress" -ForegroundColor Yellow

$checklistPayload = @{
    title   = "Release Checklist"
    content = @{
        schemaVersion = 2
        bodyHtml      = "<h2>Sprint Checklist</h2>"
        plainText     = "Sprint Checklist"
        drawings      = @()
        audioRecordings = @()
        attachments   = @()
        checklists    = @(
            @{ id = "chk_1"; text = "Run unit tests"; completed = $true; indent = 0; order = 0 },
            @{ id = "chk_2"; text = "Audit memory leaks"; completed = $false; indent = 1; order = 1 },
            @{ id = "chk_3"; text = "Deploy to production"; completed = $false; indent = 0; order = 2 }
        )
    }
} | ConvertTo-Json -Depth 5

$chkNoteRes = Invoke-RestMethod -Uri "$BaseUrl/api/notes" `
    -Method Post `
    -Body $checklistPayload `
    -ContentType "application/json" `
    -WebSession $session

$chkNoteId = $chkNoteRes.note.id
Assert-Test ($chkNoteRes.note.content.checklists.Length -eq 3) "Checklist note created with 3 items"
Assert-Test ($chkNoteRes.note.content.checklists[1].indent -eq 1) "Second checklist item has indentation level 1"

# Update checklist item (toggle completed)
$updatedChecklists = @(
    @{ id = "chk_1"; text = "Run unit tests"; completed = $true; indent = 0; order = 0 },
    @{ id = "chk_2"; text = "Audit memory leaks"; completed = $true; indent = 1; order = 1 },
    @{ id = "chk_3"; text = "Deploy to production"; completed = $true; indent = 0; order = 2 }
)

$updateChkRes = Invoke-RestMethod -Uri "$BaseUrl/api/notes/$chkNoteId" `
    -Method Put `
    -Body (@{
        content = @{
            schemaVersion = 2
            bodyHtml      = "<h2>Sprint Checklist</h2>"
            plainText     = "Sprint Checklist"
            drawings      = @()
            audioRecordings = @()
            attachments   = @()
            checklists    = $updatedChecklists
        }
    } | ConvertTo-Json -Depth 5) `
    -ContentType "application/json" `
    -WebSession $session

Assert-Test ($updateChkRes.note.version -eq 2) "Checklist update incremented note to version 2"
Assert-Test ($updateChkRes.note.content.checklists[1].completed -eq $true) "Checklist item 2 persisted as completed"

# --- SCENARIO 8: IN-APP STICKY NOTES CANVAS ---
Write-Host "`n--> Scenario 8: Sticky Notes Creation, Position, Minimization & Conversion" -ForegroundColor Yellow

# 1. Create Sticky Note
$stickyPayload = @{
    text   = "Review Cloudflare tunnel timeout configs`nCheck keep-alive probes"
    color  = "#fef08a"
    posX   = 120
    posY   = 80
    width  = 240
    height = 240
} | ConvertTo-Json

$stickyRes = Invoke-RestMethod -Uri "$BaseUrl/api/notes/sticky" `
    -Method Post `
    -Body $stickyPayload `
    -ContentType "application/json" `
    -WebSession $session

$stickyId = $stickyRes.sticky.id
Assert-Test ($stickyId -ne $null) "Created in-app sticky note at (120, 80)"

# 2. Update Sticky Note (Minimize and Pin)
$updStickyRes = Invoke-RestMethod -Uri "$BaseUrl/api/notes/sticky" `
    -Method Put `
    -Body (@{ id = $stickyId; isMinimized = $true; isPinned = $true } | ConvertTo-Json) `
    -ContentType "application/json" `
    -WebSession $session
Assert-Test ($updStickyRes.sticky.isMinimized -eq $true -and $updStickyRes.sticky.isPinned -eq $true) "Sticky note minimized and pinned"

# 3. Convert Sticky Note into Full Note
$convertRes = Invoke-RestMethod -Uri "$BaseUrl/api/notes/sticky" `
    -Method Post `
    -Body (@{ action = "convert_to_note"; stickyId = $stickyId } | ConvertTo-Json) `
    -ContentType "application/json" `
    -WebSession $session

$convertedNoteId = $convertRes.noteId
Assert-Test ($convertedNoteId -ne $null) "Converted sticky note into full Note ID: $convertedNoteId"
Assert-Test ($convertRes.note.title -match "Review Cloudflare tunnel") "Converted note received title from first line of sticky"

# 4. Delete Sticky Note
$delStickyRes = Invoke-RestMethod -Uri "$BaseUrl/api/notes/sticky?id=$stickyId" -Method Delete -WebSession $session
Assert-Test ($delStickyRes.success -eq $true) "Deleted original sticky note"

# --- SCENARIO 9: NOTE REMINDERS & TIME ZONES ---
Write-Host "`n--> Scenario 9: Note Reminders, Time Zones & History Audit Log" -ForegroundColor Yellow

# 1. Create Reminder
$dueTime = (Get-Date).AddHours(2).ToString("o")
$reminderPayload = @{
    noteId     = $convertedNoteId
    title      = "Security Review Deadline"
    dueAt      = $dueTime
    timeZone   = "America/New_York"
    recurrence = "DAILY"
} | ConvertTo-Json

$reminderRes = Invoke-RestMethod -Uri "$BaseUrl/api/notes/reminders" `
    -Method Post `
    -Body $reminderPayload `
    -ContentType "application/json" `
    -WebSession $session

$reminderId = $reminderRes.reminder.id
Assert-Test ($reminderId -ne $null) "Created reminder for note '$convertedNoteId'"
Assert-Test ($reminderRes.reminder.timeZone -eq "America/New_York") "Reminder recorded time zone 'America/New_York'"
Assert-Test ($reminderRes.reminder.recurrence -eq "DAILY") "Reminder recorded recurrence 'DAILY'"

# 2. Snooze Reminder (+30 minutes)
$snoozeRes = Invoke-RestMethod -Uri "$BaseUrl/api/notes/reminders" `
    -Method Put `
    -Body (@{ id = $reminderId; action = "SNOOZE"; snoozeMinutes = 30 } | ConvertTo-Json) `
    -ContentType "application/json" `
    -WebSession $session
Assert-Test ($snoozeRes.reminder.status -eq "SNOOZED") "Snoozed reminder successfully"
Assert-Test ($snoozeRes.reminder.history.Length -ge 2) "Audit history logged both CREATED and SNOOZED events"

# 3. Complete Reminder
$completeRes = Invoke-RestMethod -Uri "$BaseUrl/api/notes/reminders" `
    -Method Put `
    -Body (@{ id = $reminderId; action = "COMPLETE" } | ConvertTo-Json) `
    -ContentType "application/json" `
    -WebSession $session
Assert-Test ($completeRes.reminder.status -eq "COMPLETED") "Marked reminder as COMPLETED"

# 4. Delete Reminder
$delRemRes = Invoke-RestMethod -Uri "$BaseUrl/api/notes/reminders?id=$reminderId" -Method Delete -WebSession $session
Assert-Test ($delRemRes.success -eq $true) "Deleted reminder"

# --- SCENARIO 10: SAVED SEARCHES, SMART COLLECTIONS & NON-INTERFERENCE ---
Write-Host "`n--> Scenario 10: Saved Searches, Smart Collections & Non-Interference" -ForegroundColor Yellow

# 1. Create Saved Search
$searchPayload = @{
    name       = "Sprint Q4 Critical Notes"
    query      = "sprint-q4"
    filterJson = @{ color = "all"; type = "all"; sort = "lastEdited" }
} | ConvertTo-Json

$savedSearchRes = Invoke-RestMethod -Uri "$BaseUrl/api/notes/saved-searches" `
    -Method Post `
    -Body $searchPayload `
    -ContentType "application/json" `
    -WebSession $session
$searchId = $savedSearchRes.search.id
Assert-Test ($searchId -ne $null) "Created saved search '$($savedSearchRes.search.name)'"

# 2. Query Saved Searches and Smart Collections
$listSearches = Invoke-RestMethod -Uri "$BaseUrl/api/notes/saved-searches" -Method Get -WebSession $session
Assert-Test ($listSearches.searches.Length -ge 1) "Retrieved saved searches list"
Assert-Test ($listSearches.smartCollections.Length -ge 5) "Retrieved smart collections presets (>= 5)"

# 3. Clean up Saved Search
$delSearchRes = Invoke-RestMethod -Uri "$BaseUrl/api/notes/saved-searches?id=$searchId" -Method Delete -WebSession $session
Assert-Test ($delSearchRes.success -eq $true) "Deleted saved search"

# 4. Non-Interference Verification
$driveFiles = Invoke-RestMethod -Uri "$BaseUrl/api/drive" -Method Get -WebSession $session
$vaultItems = Invoke-RestMethod -Uri "$BaseUrl/api/vault/items" -Method Get -WebSession $session
Assert-Test ($driveFiles.files.Length -ge 1) "Drive files intact ($($driveFiles.files.Length) files)"
Assert-Test ($vaultItems.items.Length -ge 1) "SecureVault intact ($($vaultItems.items.Length) secrets)"

Write-Host "============================================================" -ForegroundColor Cyan
Write-Host "  ALL 10 ORGANIZATION & PRODUCTIVITY TESTS PASSED!          " -ForegroundColor Green
Write-Host "============================================================" -ForegroundColor Cyan
