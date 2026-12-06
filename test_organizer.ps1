# Smart Vault Organizer Acceptance Test Script
$session = New-Object Microsoft.PowerShell.Commands.WebRequestSession
$loginBody = '{"email":"admin@nexavault.local","password":"password123"}'
$login = Invoke-RestMethod -Uri "http://127.0.0.1:3000/api/auth/login" -Method Post -Body $loginBody -ContentType "application/json" -WebSession $session
Write-Output "=== 1. AUTHENTICATION ==="
Write-Output "Logged in as: $($login.user.email) (ID: $($login.user.id))"

Write-Output "`n=== 2. SEEDING TEST DUPLICATE ==="
Set-Location -Path "C:\Users\Brett\.gemini\antigravity\scratch\nexavault"
node -e "
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
async function main() {
  const original = await prisma.fileItem.findFirst({ where: { name: { contains: 'CARTRADE' }, deletedAt: null } });
  if (original) {
    const existingDup = await prisma.fileItem.findFirst({ where: { name: 'CARTRADE_ANNUALREPORT_2025_Copy.pdf', deletedAt: null } });
    if (!existingDup) {
      const dup = await prisma.fileItem.create({
        data: {
          name: 'CARTRADE_ANNUALREPORT_2025_Copy.pdf',
          extension: original.extension,
          mimeType: original.mimeType,
          size: original.size,
          userId: original.userId,
          physicalObjectId: original.physicalObjectId,
          category: 'FINANCIAL',
          tags: 'Annual Report, 2025',
        }
      });
      console.log('Created exact duplicate FileItem:', dup.id);
    } else {
      console.log('Duplicate already exists:', existingDup.id);
    }
  }
}
main();
"

Write-Output "`n=== 3. DUPLICATE DETECTION ==="
$dupRes = Invoke-RestMethod -Uri "http://127.0.0.1:3000/api/organizer/duplicates" -Method Get -WebSession $session
Write-Output "Groups found: $($dupRes.groups.Count)"
Write-Output "Reclaimable Bytes: $($dupRes.totalReclaimableBytes)"
$dupGroup = $dupRes.groups[0]
Write-Output "Match Level: $($dupGroup.matchLevel)"
Write-Output "Match Criteria: $($dupGroup.matchCriteria)"
Write-Output "Preferred File ID: $($dupGroup.preferredFileId)"
$dupFileToTrash = $dupGroup.files | Where-Object { -not $_.isPreferredCopy } | Select-Object -First 1
Write-Output "Candidate for cleanup: $($dupFileToTrash.name) (ID: $($dupFileToTrash.id))"

Write-Output "`n=== 4. SAFE CLEANUP TO TRASH ==="
$trashBody = @{ fileIds = @($dupFileToTrash.id) } | ConvertTo-Json
$trashRes = Invoke-RestMethod -Uri "http://127.0.0.1:3000/api/organizer/duplicates" -Method Post -Body $trashBody -ContentType "application/json" -WebSession $session
Write-Output "Cleaned files count: $($trashRes.filesTrashed)"
Write-Output "Bytes reclaimed: $($trashRes.bytesReclaimed)"
Write-Output "Audit ID: $($trashRes.auditId)"

Write-Output "`n=== 5. REVERSIBILITY / 1-CLICK UNDO ==="
$undoBody = @{ action = "undo"; auditId = $trashRes.auditId } | ConvertTo-Json
$undoRes = Invoke-RestMethod -Uri "http://127.0.0.1:3000/api/organizer/audit" -Method Post -Body $undoBody -ContentType "application/json" -WebSession $session
Write-Output "Undo Success: $($undoRes.success)"
Write-Output "Undo Message: $($undoRes.message)"

Write-Output "`n=== 6. SMART SUGGESTIONS ==="
$sugPost = @{ action = "generate" } | ConvertTo-Json
$sugRes = Invoke-RestMethod -Uri "http://127.0.0.1:3000/api/organizer/suggestions" -Method Post -Body $sugPost -ContentType "application/json" -WebSession $session
Write-Output "Generated suggestions count: $($sugRes.count)"
$sugRes.suggestions | Select-Object -First 3 | ForEach-Object {
    Write-Output "  Suggestion: $($_.type) on $($_.fileName) -> $($_.suggestedValue) (Conf: $($_.confidence))"
}

Write-Output "`n=== 7. SMART FOLDERS & CRITERIA RULES ==="
$sfRes = Invoke-RestMethod -Uri "http://127.0.0.1:3000/api/organizer/smart-folders" -Method Get -WebSession $session
Write-Output "Smart Folders available: $($sfRes.smartFolders.Count)"
$sfRes.smartFolders | ForEach-Object {
    Write-Output "  Folder: $($_.name) | Match Count: $($_.matchCount) | Rules: $($_.rules.Count)"
}

Write-Output "`n=== 8. REAL STORAGE INSIGHTS ==="
$stRes = Invoke-RestMethod -Uri "http://127.0.0.1:3000/api/organizer/storage" -Method Get -WebSession $session
Write-Output "Measured Storage: $($stRes.measuredUsedBytes) bytes"
Write-Output "Total Files: $($stRes.totalFileCount)"
Write-Output "Categories found: $($stRes.breakdown.Count)"
$stRes.breakdown | ForEach-Object {
    Write-Output "  Category: $($_.label) -> $($_.bytes) bytes ($($_.percentage.ToString('F1'))%)"
}
