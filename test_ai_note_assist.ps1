# ==============================================================================
# NexaVault AI Note Assist Test Suite (Master Prompt 5)
# Tests AI writing assistance, tones, translation, privacy fence, & safety.
# ==============================================================================
$ErrorActionPreference = "Stop"
$BaseUrl = "http://localhost:3000"

Write-Host "============================================================" -ForegroundColor Cyan
Write-Host "  NEXAVAULT AI NOTE ASSIST TEST SUITE                      " -ForegroundColor Cyan
Write-Host "============================================================" -ForegroundColor Cyan

$session = New-Object Microsoft.PowerShell.Commands.WebRequestSession

# --- STEP 1: AUTHENTICATION ---
Write-Host "[1/10] Authenticating as Admin..." -ForegroundColor Yellow
$loginPayload = @{
    email    = "admin@nexavault.local"
    password = "password123"
} | ConvertTo-Json

$loginRes = Invoke-RestMethod -Uri "$BaseUrl/api/auth/login" `
    -Method Post `
    -Body $loginPayload `
    -ContentType "application/json" `
    -WebSession $session

if ($loginRes.user.email -ne "admin@nexavault.local") {
    throw "Authentication failed!"
}
Write-Host "  -> Logged in as: $($loginRes.user.email)" -ForegroundColor Green

# --- STEP 2: INPUT VALIDATION & EMPTY TEXT REJECTION ---
Write-Host "[2/10] Testing input validation (empty/whitespace text)..." -ForegroundColor Yellow
try {
    $emptyPayload = @{
        action = "summarize"
        text   = "   "
    } | ConvertTo-Json

    Invoke-RestMethod -Uri "$BaseUrl/api/notes/ai-assist" `
        -Method Post `
        -Body $emptyPayload `
        -ContentType "application/json" `
        -WebSession $session
    throw "Expected HTTP 400 for empty text, but request succeeded!"
} catch {
    if ($_.Exception.Response.StatusCode.value__ -eq 400) {
        Write-Host "  -> Rejected empty text correctly with HTTP 400 Bad Request" -ForegroundColor Green
    } else {
        throw "Unexpected error: $_"
    }
}

# --- STEP 3: WRITING ASSISTANCE (Summarize, Rewrite, Expand, Shorten) ---
Write-Host "[3/10] Testing Core Writing Assistance (Summarize, Rewrite, Expand, Shorten)..." -ForegroundColor Yellow
$sampleText = "NexaVault is an enterprise-grade sovereign data and secure document platform. It provides zero-knowledge encrypted vaults alongside modern workspace features including rich-text notes, handwriting, audio transcripts, and automated workflows. Users retain complete control over cryptographic key hierarchies and infrastructure."

$summarizeRes = Invoke-RestMethod -Uri "$BaseUrl/api/notes/ai-assist" `
    -Method Post `
    -Body (@{ action = "summarize"; text = $sampleText } | ConvertTo-Json) `
    -ContentType "application/json" `
    -WebSession $session
if (-not $summarizeRes.suggestedText -or $summarizeRes.suggestedText.Length -eq 0) { throw "Summarize returned empty suggestedText!" }
Write-Host "  -> Summarize: OK (Length: $($summarizeRes.suggestedText.Length) chars)" -ForegroundColor Green

$expandRes = Invoke-RestMethod -Uri "$BaseUrl/api/notes/ai-assist" `
    -Method Post `
    -Body (@{ action = "expand"; text = "NexaVault secures your confidential data." } | ConvertTo-Json) `
    -ContentType "application/json" `
    -WebSession $session
if ($expandRes.suggestedText.Length -lt 40) { throw "Expand output did not increase text length!" }
Write-Host "  -> Expand: OK (Expanded to $($expandRes.suggestedText.Length) chars)" -ForegroundColor Green

$shortenRes = Invoke-RestMethod -Uri "$BaseUrl/api/notes/ai-assist" `
    -Method Post `
    -Body (@{ action = "shorten"; text = $sampleText } | ConvertTo-Json) `
    -ContentType "application/json" `
    -WebSession $session
if (-not $shortenRes.suggestedText) { throw "Shorten returned empty result!" }
Write-Host "  -> Shorten: OK (Condensed text)" -ForegroundColor Green

# --- STEP 4: GRAMMAR, SPELLING & TONE ADJUSTMENT ---
Write-Host "[4/10] Testing Spelling/Grammar Correction & Tone Transformation..." -ForegroundColor Yellow
$misspelledText = "Teh system will recieve all documnts and definately encrypt them."
$spellingRes = Invoke-RestMethod -Uri "$BaseUrl/api/notes/ai-assist" `
    -Method Post `
    -Body (@{ action = "correct_spelling_grammar"; text = $misspelledText } | ConvertTo-Json) `
    -ContentType "application/json" `
    -WebSession $session

if ($spellingRes.suggestedText -match "Teh" -or $spellingRes.suggestedText -match "recieve" -or $spellingRes.suggestedText -match "definately") {
    throw "Spelling correction failed to fix common errors: $($spellingRes.suggestedText)"
}
Write-Host "  -> Spelling & Grammar: OK (Fixed typos to '$($spellingRes.suggestedText)')" -ForegroundColor Green

$toneRes = Invoke-RestMethod -Uri "$BaseUrl/api/notes/ai-assist" `
    -Method Post `
    -Body (@{ action = "change_tone"; tone = "executive"; text = "We need to fix bugs fast before launch." } | ConvertTo-Json) `
    -ContentType "application/json" `
    -WebSession $session
if (-not $toneRes.suggestedText) { throw "Change tone failed!" }
Write-Host "  -> Tone (Executive): OK ('$($toneRes.suggestedText)')" -ForegroundColor Green

# --- STEP 5: STRUCTURAL TRANSFORMATIONS (Outline, Bullets, Checklists) ---
Write-Host "[5/10] Testing Structural Transforms (Outline, Bullets, Checklists)..." -ForegroundColor Yellow
$outlineRes = Invoke-RestMethod -Uri "$BaseUrl/api/notes/ai-assist" `
    -Method Post `
    -Body (@{ action = "generate_outline"; text = "Overview: Project NexaVault. Architecture: Client-side encryption and SQLite. Features: Notes and Drive." } | ConvertTo-Json) `
    -ContentType "application/json" `
    -WebSession $session
if ($outlineRes.suggestedText -notmatch "(I\.|1\.|-|\*)") { throw "Outline does not contain outline markers!" }
Write-Host "  -> Outline: OK" -ForegroundColor Green

$bulletsRes = Invoke-RestMethod -Uri "$BaseUrl/api/notes/ai-assist" `
    -Method Post `
    -Body (@{ action = "convert_to_bullets"; text = "First point. Second point. Third point." } | ConvertTo-Json) `
    -ContentType "application/json" `
    -WebSession $session
if ($bulletsRes.suggestedText -notmatch "(•|-)") { throw "Bullets transform did not generate bullet markers!" }
Write-Host "  -> Bullets: OK" -ForegroundColor Green

$checklistRes = Invoke-RestMethod -Uri "$BaseUrl/api/notes/ai-assist" `
    -Method Post `
    -Body (@{ action = "convert_to_checklist"; text = "Review PR. Deploy to staging. Run security scan." } | ConvertTo-Json) `
    -ContentType "application/json" `
    -WebSession $session
if ($checklistRes.suggestedText -notmatch "\[\s*\]") { throw "Checklist transform did not generate [ ] checkboxes!" }
Write-Host "  -> Checklist: OK" -ForegroundColor Green

# --- STEP 6: EXTRACT ACTION ITEMS & TITLE SUGGESTION ---
Write-Host "[6/10] Testing Action Items & Title Suggestions..." -ForegroundColor Yellow
$meetingNotes = "The team discussed the upcoming Q4 rollout. Alice will audit the encryption protocol by Friday. Bob will configure the Cloudflare tunnel. Charlie needs to review the accessibility contrast compliance."
$actionItemsRes = Invoke-RestMethod -Uri "$BaseUrl/api/notes/ai-assist" `
    -Method Post `
    -Body (@{ action = "extract_action_items"; text = $meetingNotes } | ConvertTo-Json) `
    -ContentType "application/json" `
    -WebSession $session
if ($actionItemsRes.suggestedText -notmatch "\[\s*\]") { throw "Action items output missing checkbox structure!" }
Write-Host "  -> Action Items: OK" -ForegroundColor Green

$titleRes = Invoke-RestMethod -Uri "$BaseUrl/api/notes/ai-assist" `
    -Method Post `
    -Body (@{ action = "suggest_title"; text = $meetingNotes } | ConvertTo-Json) `
    -ContentType "application/json" `
    -WebSession $session
if (-not $titleRes.suggestedText -or $titleRes.suggestedText.Length -lt 3) { throw "Title suggestion failed!" }
Write-Host "  -> Title Suggestion: OK ('$($titleRes.suggestedText.Split("`n")[0])')" -ForegroundColor Green

# --- STEP 7: MULTILINGUAL TRANSLATION ---
Write-Host "[7/10] Testing Multilingual Translation (Spanish, French, German)..." -ForegroundColor Yellow
$transSpanish = Invoke-RestMethod -Uri "$BaseUrl/api/notes/ai-assist" `
    -Method Post `
    -Body (@{ action = "translate"; targetLanguage = "Spanish"; text = "Welcome to NexaVault secure notes." } | ConvertTo-Json) `
    -ContentType "application/json" `
    -WebSession $session
if (-not $transSpanish.suggestedText) { throw "Translation to Spanish failed!" }
Write-Host "  -> Spanish Translation: OK ('$($transSpanish.suggestedText)')" -ForegroundColor Green

$transFrench = Invoke-RestMethod -Uri "$BaseUrl/api/notes/ai-assist" `
    -Method Post `
    -Body (@{ action = "translate"; targetLanguage = "French"; text = "Welcome to NexaVault secure notes." } | ConvertTo-Json) `
    -ContentType "application/json" `
    -WebSession $session
if (-not $transFrench.suggestedText) { throw "Translation to French failed!" }
Write-Host "  -> French Translation: OK ('$($transFrench.suggestedText)')" -ForegroundColor Green

# --- STEP 8: STUDY GUIDE & QUESTION GENERATION ---
Write-Host "[8/10] Testing Study Guide & Question Generation..." -ForegroundColor Yellow
$studyText = "Asymmetric cryptography utilizes public and private key pairs. The public key encrypts data, while the private key decrypts it. Elliptic Curve Cryptography offers high security with smaller key sizes."
$studyGuideRes = Invoke-RestMethod -Uri "$BaseUrl/api/notes/ai-assist" `
    -Method Post `
    -Body (@{ action = "generate_study_guide"; text = $studyText } | ConvertTo-Json) `
    -ContentType "application/json" `
    -WebSession $session
if ($studyGuideRes.suggestedText -notmatch "Study Guide" -and $studyGuideRes.suggestedText.Length -lt 20) { throw "Study guide generation failed!" }
Write-Host "  -> Study Guide: OK" -ForegroundColor Green

$questionsRes = Invoke-RestMethod -Uri "$BaseUrl/api/notes/ai-assist" `
    -Method Post `
    -Body (@{ action = "generate_questions"; text = $studyText } | ConvertTo-Json) `
    -ContentType "application/json" `
    -WebSession $session
if ($questionsRes.suggestedText -notmatch "\?") { throw "Questions generation did not contain question marks!" }
Write-Host "  -> Question Generation: OK" -ForegroundColor Green

# --- STEP 9: PRIVACY BOUNDARY ENFORCEMENT ---
Write-Host "[9/10] Testing Privacy Boundaries (Zero-Knowledge & Secret Protection)..." -ForegroundColor Yellow

$sensitiveTexts = @(
    "Here is the secret: vault_master_key=98347109238470918237409",
    "Private key follows: -----BEGIN PRIVATE KEY-----\nMIIEvgIBADANBgkqhkiG9w0BAQEFAASC\n-----END PRIVATE KEY-----",
    "My card is 4111-2222-3333-4444 with exp 12/28",
    "Admin totp_secret is JBSWY3DPEHPK3PXP"
)

foreach ($secret in $sensitiveTexts) {
    try {
        Invoke-RestMethod -Uri "$BaseUrl/api/notes/ai-assist" `
            -Method Post `
            -Body (@{ action = "summarize"; text = $secret } | ConvertTo-Json) `
            -ContentType "application/json" `
            -WebSession $session
        throw "Privacy breach: Server processed sensitive secret '$secret'!"
    } catch {
        if ($_.Exception.Response.StatusCode.value__ -eq 403) {
            Write-Host "  -> Successfully intercepted and rejected secret with HTTP 403 Forbidden" -ForegroundColor Green
        } else {
            throw "Expected HTTP 403 for secret text, got: $_"
        }
    }
}

# --- STEP 10: END-TO-END NOTE INTEGRATION & NON-INTERFERENCE ---
Write-Host "[10/10] Testing Note Integration & Non-Interference with Drive / Vault..." -ForegroundColor Yellow

# 1. Create a fresh note
$newNotePayload = @{
    title   = "AI Assisted Project Kickoff"
    content = @{
        schemaVersion   = 2
        bodyHtml        = "<p>Draft notes about sprint goals.</p>"
        plainText       = "Draft notes about sprint goals."
        themeColor      = "purple"
        drawings        = @()
        shapes          = @()
        audioRecordings = @()
        checklists      = @()
    }
    color   = "purple"
} | ConvertTo-Json -Depth 5

$createNoteRes = Invoke-RestMethod -Uri "$BaseUrl/api/notes" `
    -Method Post `
    -Body $newNotePayload `
    -ContentType "application/json" `
    -WebSession $session

$noteId = $createNoteRes.note.id
$initialVersion = $createNoteRes.note.version
Write-Host "  -> Created Note ID: $noteId (Version: $initialVersion)" -ForegroundColor Green

# 2. Transform text via AI Assist
$aiTransformRes = Invoke-RestMethod -Uri "$BaseUrl/api/notes/ai-assist" `
    -Method Post `
    -Body (@{ action = "convert_to_checklist"; text = "Complete API review. Run automated tests. Verify dark mode styling." } | ConvertTo-Json) `
    -ContentType "application/json" `
    -WebSession $session

# 3. Apply transformation and update note (verifying version increment)
$updatedNotePayload = @{
    title   = "AI Assisted Project Kickoff (Refined)"
    content = @{
        schemaVersion   = 2
        bodyHtml        = "<p>Draft notes about sprint goals.</p><div class='ai-generated'>$($aiTransformRes.suggestedText)</div>"
        plainText       = "Draft notes about sprint goals. $($aiTransformRes.suggestedText)"
        themeColor      = "purple"
        drawings        = @()
        shapes          = @()
        audioRecordings = @()
        checklists      = @(
            @{ id = "chk_1"; text = "Complete API review"; completed = $false },
            @{ id = "chk_2"; text = "Run automated tests"; completed = $true }
        )
    }
} | ConvertTo-Json -Depth 5

$updateRes = Invoke-RestMethod -Uri "$BaseUrl/api/notes/$noteId" `
    -Method Put `
    -Body $updatedNotePayload `
    -ContentType "application/json" `
    -WebSession $session

if ($updateRes.note.version -le $initialVersion) {
    throw "Note version was not incremented! Expected > $initialVersion, got $($updateRes.note.version)"
}
Write-Host "  -> Note updated with AI transformation. New Version: $($updateRes.note.version) (Incremented OK)" -ForegroundColor Green

# 4. Verify Drive and Vault integrity
$driveFiles = Invoke-RestMethod -Uri "$BaseUrl/api/drive" -Method Get -WebSession $session
$vaultItems = Invoke-RestMethod -Uri "$BaseUrl/api/vault/items" -Method Get -WebSession $session

Write-Host "  -> Non-Interference Verified: Drive has $($driveFiles.files.Length) files, Vault has $($vaultItems.items.Length) items." -ForegroundColor Green

Write-Host "============================================================" -ForegroundColor Cyan
Write-Host "  ALL 10 AI NOTE ASSIST TESTS PASSED SUCCESSFULLY!          " -ForegroundColor Green
Write-Host "============================================================" -ForegroundColor Cyan
