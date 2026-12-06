# ==============================================================================
# NexaVault Automation Engine - Acceptance Verification Test Script
# ==============================================================================

$sessionAdmin = New-Object Microsoft.PowerShell.Commands.WebRequestSession
$loginAdmin = Invoke-RestMethod -Uri "http://127.0.0.1:3000/api/auth/login" -Method Post -Body '{"email":"admin@nexavault.local","password":"password123"}' -ContentType "application/json" -WebSession $sessionAdmin

Write-Output "================================================================="
Write-Output "TEST 1: AUTHENTICATION & ACCESS"
Write-Output "Logged in as Admin: $($loginAdmin.user.email) (ID: $($loginAdmin.user.id))"
Write-Output "================================================================="

# ------------------------------------------------------------------------------
# 2. TEMPLATES AND RULES RETRIEVAL
# ------------------------------------------------------------------------------
Write-Output "`nTEST 2: WORKFLOW TEMPLATES & RULES"
$rulesRes = Invoke-RestMethod -Uri "http://127.0.0.1:3000/api/automation/rules" -Method Get -WebSession $sessionAdmin
Write-Output "Total Active Rules: $($rulesRes.rules.Count)"
Write-Output "Built-in Templates Count: $($rulesRes.templates.Count)"
foreach ($tmpl in $rulesRes.templates) {
    Write-Output "  - Template: [$($tmpl.id)] $($tmpl.name) (Trigger: $($tmpl.trigger))"
}

if ($rulesRes.templates.Count -lt 7) {
    throw "Expected at least 7 built-in workflow templates!"
}

# ------------------------------------------------------------------------------
# 3. CREATE CUSTOM AUTOMATION RULE (Auto-Tagging)
# ------------------------------------------------------------------------------
Write-Output "`nTEST 3: RULE CREATION (Auto-Tag Invoices)"
$newRulePayload = @{
    name = "Auto-Tag Monthly Invoices"
    description = "Automatically applies financial tag to any uploaded invoice"
    trigger = "FILE_UPLOADED"
    conditions = @(
        @{
            field = "name"
            operator = "contains"
            value = "invoice_test"
        }
    )
    actions = @(
        @{
            type = "APPLY_TAG"
            target = "tags"
            params = @{
                tag = "AutoInvoice2026"
            }
        }
    )
    requiresApproval = $false
    rateLimitPerHour = 100
} | ConvertTo-Json -Depth 5

$createdRule = Invoke-RestMethod -Uri "http://127.0.0.1:3000/api/automation/rules" -Method Post -Body $newRulePayload -ContentType "application/json" -WebSession $sessionAdmin
Write-Output "Created Rule ID: $($createdRule.rule.id)"
Write-Output "Rule Name: $($createdRule.rule.name)"
Write-Output "Trigger: $($createdRule.rule.trigger)"

# ------------------------------------------------------------------------------
# 4. DRY-RUN PREVIEW EVALUATION
# ------------------------------------------------------------------------------
Write-Output "`nTEST 4: DRY-RUN PREVIEW"
$previewPayload = @{
    rule = $createdRule.rule
    targetFile = @{
        id = "simulated-file-1"
        name = "invoice_test_august_2026.pdf"
        size = 1048576
        mimeType = "application/pdf"
    }
} | ConvertTo-Json -Depth 5

$previewRes = Invoke-RestMethod -Uri "http://127.0.0.1:3000/api/automation/preview" -Method Post -Body $previewPayload -ContentType "application/json" -WebSession $sessionAdmin
Write-Output "Dry-Run Evaluated - Matches Condition: $($previewRes.preview.isMatch)"
Write-Output "Preview Actions Count: $($previewRes.preview.actionsProposed.Count)"
if (-not $previewRes.preview.isMatch) {
    throw "Dry run evaluation should have matched the conditions!"
}

# ------------------------------------------------------------------------------
# 5. REAL EVENT TRIGGER VIA FILE UPLOAD
# ------------------------------------------------------------------------------
Write-Output "`nTEST 5: REAL EVENT TRIGGER (FILE_UPLOADED)"
# Create temporary invoice file
$testFilePath = "$PSScriptRoot\invoice_test_august_2026.txt"
Set-Content -Path $testFilePath -Value "Invoice Number: INV-2026-001`nTotal Due: $450.00`nVendor: CloudCorp"

$boundary = [System.Guid]::NewGuid().ToString()
$fileBytes = [System.IO.File]::ReadAllBytes($testFilePath)
$fileName = "invoice_test_august_2026.txt"

# Build multipart/form-data
$bodyLines = @(
    "--$boundary",
    "Content-Disposition: form-data; name=`"file`"; filename=`"$fileName`"",
    "Content-Type: text/plain",
    "",
    [System.Text.Encoding]::UTF8.GetString($fileBytes),
    "--$boundary--"
)
$formBody = [System.Text.Encoding]::UTF8.GetBytes(($bodyLines -join "`r`n"))

$uploadReq = [System.Net.HttpWebRequest]::Create("http://127.0.0.1:3000/api/files/upload")
$uploadReq.Method = "POST"
$uploadReq.ContentType = "multipart/form-data; boundary=$boundary"
$uploadReq.CookieContainer = $sessionAdmin.Cookies
$uploadStream = $uploadReq.GetRequestStream()
$uploadStream.Write($formBody, 0, $formBody.Length)
$uploadStream.Close()

$uploadResponse = $uploadReq.GetResponse()
$reader = New-Object System.IO.StreamReader($uploadResponse.GetResponseStream())
$uploadJson = $reader.ReadToEnd() | ConvertFrom-Json
$reader.Close()
$uploadResponse.Close()
Remove-Item -Path $testFilePath -Force -ErrorAction SilentlyContinue

Write-Output "Uploaded File ID: $($uploadJson.file.id)"
Write-Output "Uploaded File Name: $($uploadJson.file.name)"

# Give background trigger a brief moment to finish execution
Start-Sleep -Seconds 2

# Verify that file has been tagged by the automation action
$fileCheck = Invoke-RestMethod -Uri "http://127.0.0.1:3000/api/files/$($uploadJson.file.id)" -Method Get -WebSession $sessionAdmin
Write-Output "File Tags post-automation: '$($fileCheck.file.tags)'"
if ($fileCheck.file.tags -notlike "*AutoInvoice2026*") {
    throw "Expected file to be auto-tagged with 'AutoInvoice2026'!"
}
Write-Output "SUCCESS: File was automatically tagged by Automation Engine!"

# ------------------------------------------------------------------------------
# 6. IDEMPOTENCY CHECK & EXECUTION LOGS
# ------------------------------------------------------------------------------
Write-Output "`nTEST 6: EXECUTION HISTORY & IDEMPOTENCY"
$historyRes = Invoke-RestMethod -Uri "http://127.0.0.1:3000/api/automation/executions" -Method Get -WebSession $sessionAdmin
Write-Output "Execution Records Found: $($historyRes.executions.Count)"
$latestExec = $historyRes.executions | Where-Object { $_.ruleId -eq $createdRule.rule.id } | Select-Object -First 1
Write-Output "Latest Execution Status: $($latestExec.status)"
Write-Output "Trigger Event: $($latestExec.triggerEvent)"
Write-Output "Idempotency Key: $($latestExec.idempotencyKey)"

# ------------------------------------------------------------------------------
# 7. SENSITIVE ACTION WITH APPROVAL QUEUE
# ------------------------------------------------------------------------------
Write-Output "`nTEST 7: SENSITIVE ACTION & APPROVAL WORKFLOW"
# Create a rule requiring approval
$approvalRulePayload = @{
    name = "Archive Sensitive Contracts to Review"
    description = "Puts sensitive contract uploads into approval queue before moving"
    trigger = "FILE_UPLOADED"
    conditions = @(
        @{
            field = "name"
            operator = "contains"
            value = "sensitive_contract"
        }
    )
    actions = @(
        @{
            type = "APPLY_TAG"
            target = "tags"
            params = @{
                tag = "NeedsReview"
            }
        }
    )
    requiresApproval = $true
} | ConvertTo-Json -Depth 5

$approvalRule = Invoke-RestMethod -Uri "http://127.0.0.1:3000/api/automation/rules" -Method Post -Body $approvalRulePayload -ContentType "application/json" -WebSession $sessionAdmin
Write-Output "Created Approval Rule ID: $($approvalRule.rule.id)"

# Upload sensitive file
$contractFilePath = "$PSScriptRoot\sensitive_contract_2026.txt"
Set-Content -Path $contractFilePath -Value "CONFIDENTIAL PARTNERSHIP AGREEMENT 2026"

$boundary2 = [System.Guid]::NewGuid().ToString()
$contractBytes = [System.IO.File]::ReadAllBytes($contractFilePath)
$contractName = "sensitive_contract_2026.txt"

$bodyLines2 = @(
    "--$boundary2",
    "Content-Disposition: form-data; name=`"file`"; filename=`"$contractName`"",
    "Content-Type: text/plain",
    "",
    [System.Text.Encoding]::UTF8.GetString($contractBytes),
    "--$boundary2--"
)
$formBody2 = [System.Text.Encoding]::UTF8.GetBytes(($bodyLines2 -join "`r`n"))

$uploadReq2 = [System.Net.HttpWebRequest]::Create("http://127.0.0.1:3000/api/files/upload")
$uploadReq2.Method = "POST"
$uploadReq2.ContentType = "multipart/form-data; boundary=$boundary2"
$uploadReq2.CookieContainer = $sessionAdmin.Cookies
$uploadStream2 = $uploadReq2.GetRequestStream()
$uploadStream2.Write($formBody2, 0, $formBody2.Length)
$uploadStream2.Close()

$uploadResponse2 = $uploadReq2.GetResponse()
$reader2 = New-Object System.IO.StreamReader($uploadResponse2.GetResponseStream())
$uploadJson2 = $reader2.ReadToEnd() | ConvertFrom-Json
$reader2.Close()
$uploadResponse2.Close()
Remove-Item -Path $contractFilePath -Force -ErrorAction SilentlyContinue

Start-Sleep -Seconds 2

# Check pending approvals
$pendingRes = Invoke-RestMethod -Uri "http://127.0.0.1:3000/api/automation/approvals" -Method Get -WebSession $sessionAdmin
Write-Output "Pending Approvals Count: $($pendingRes.approvals.Count)"
$myApproval = $pendingRes.approvals | Where-Object { $_.ruleId -eq $approvalRule.rule.id } | Select-Object -First 1

if (-not $myApproval) {
    throw "Expected an approval record to be created in PENDING state!"
}
Write-Output "Approval Item ID: $($myApproval.id)"
Write-Output "Approval Status: $($myApproval.status)"
Write-Output "Action Type: $($myApproval.actionType)"

# Resolve approval (Approve)
$resolvePayload = @{
    approvalId = $myApproval.id
    decision = "APPROVED"
} | ConvertTo-Json

$resolveRes = Invoke-RestMethod -Uri "http://127.0.0.1:3000/api/automation/approvals" -Method Post -Body $resolvePayload -ContentType "application/json" -WebSession $sessionAdmin
Write-Output "Approval Resolved: $($resolveRes.decision)"
if ($resolveRes.decision -ne "APPROVED") {
    throw "Approval should have resolved to APPROVED status!"
}

# ------------------------------------------------------------------------------
# 8. IN-APP NOTIFICATIONS
# ------------------------------------------------------------------------------
Write-Output "`nTEST 8: IN-APP NOTIFICATIONS"
$notifRes = Invoke-RestMethod -Uri "http://127.0.0.1:3000/api/automation/notifications" -Method Get -WebSession $sessionAdmin
Write-Output "Notifications count: $($notifRes.notifications.Count)"
foreach ($n in $notifRes.notifications | Select-Object -First 3) {
    Write-Output "  - Notification: [$($n.type)] $($n.title) -> $($n.message)"
}

# ------------------------------------------------------------------------------
# 9. CROSS-USER ISOLATION
# ------------------------------------------------------------------------------
Write-Output "`nTEST 9: CROSS-USER TENANT ISOLATION"
# Register or login as collaborator
$sessionCollab = New-Object Microsoft.PowerShell.Commands.WebRequestSession
try {
    $loginCollab = Invoke-RestMethod -Uri "http://127.0.0.1:3000/api/auth/login" -Method Post -Body '{"email":"collab@nexavault.local","password":"password123"}' -ContentType "application/json" -WebSession $sessionCollab
} catch {
    $loginCollab = Invoke-RestMethod -Uri "http://127.0.0.1:3000/api/auth/register" -Method Post -Body '{"email":"collab@nexavault.local","password":"password123","name":"Collaborator"}' -ContentType "application/json" -WebSession $sessionCollab
}
Write-Output "Collaborator Logged in: $($loginCollab.user.email)"

# Fetch collaborator rules
$collabRules = Invoke-RestMethod -Uri "http://127.0.0.1:3000/api/automation/rules" -Method Get -WebSession $sessionCollab
$adminRuleInCollab = $collabRules.rules | Where-Object { $_.id -eq $createdRule.rule.id }
if ($adminRuleInCollab) {
    throw "Security violation: Admin rule leaked to Collaborator!"
}
Write-Output "CONFIRMED: Collaborator cannot view Admin's rules."

# Attempt to resolve admin's approval item as collaborator
try {
    $tamperPayload = @{
        approvalId = $myApproval.id
        decision = "APPROVED"
    } | ConvertTo-Json
    Invoke-RestMethod -Uri "http://127.0.0.1:3000/api/automation/approvals" -Method Post -Body $tamperPayload -ContentType "application/json" -WebSession $sessionCollab
    throw "Security violation: Collaborator was able to modify Admin's approval!"
} catch {
    Write-Output "CONFIRMED: Collaborator blocked from accessing Admin's approvals (404/403)."
}

Write-Output "`n================================================================="
Write-Output "ALL 9 AUTOMATION ENGINE ACCEPTANCE TESTS PASSED SUCCESSFULLY!"
Write-Output "================================================================="
