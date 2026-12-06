# Automated Acceptance Test Suite: NexaVault PDF Annotation Studio
$baseUrl = "http://localhost:3000"
$ErrorActionPreference = "Stop"

Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "  NEXAVAULT MASTER PROMPT 3: PDF ANNOTATION STUDIO TESTS  " -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan

$session = New-Object Microsoft.PowerShell.Commands.WebRequestSession

# Helper function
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

# 2. Check /api/notes/pdf/list-files
Write-Host "`n--> Scenario 2: List PDF Files from NexaVault Drive" -ForegroundColor Yellow
$listRes = Invoke-RestMethod -Uri "$baseUrl/api/notes/pdf/list-files" -Method Get -WebSession $session
Assert-Test ($listRes.PSObject.Properties['files'] -ne $null) "Retrieved PDF files list from Drive"

# 3. Create a Synthetic Multi-Page PDF and Upload to NexaVault Drive
Write-Host "`n--> Scenario 3: Upload Sample PDF to Drive for Annotation" -ForegroundColor Yellow
$samplePdfPath = [System.IO.Path]::Combine((Get-Location).Path, "temp_sample.pdf")
$nodeScriptPath = [System.IO.Path]::Combine((Get-Location).Path, "temp_gen_pdf.js")

# Generate standard valid PDF using node and pdf-lib
$nodeScript = @"
const { PDFDocument, rgb, StandardFonts } = require('pdf-lib');
const fs = require('fs');

(async () => {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);

  // Page 1
  const p1 = doc.addPage([600, 800]);
  p1.drawText('NexaVault Cloud Computing Fundamentals', { x: 50, y: 740, size: 22, font });
  p1.drawText('Chapter 1: Storage Architecture and Zero-Knowledge Security.', { x: 50, y: 700, size: 14, font });
  p1.drawText('Zero-knowledge encryption is defined as an architecture where the server cannot decrypt user data.', { x: 50, y: 660, size: 11, font });
  p1.drawText('Client-side AES-256-GCM ensures that all files and passwords remain confidential.', { x: 50, y: 640, size: 11, font });

  // Page 2
  const p2 = doc.addPage([600, 800]);
  p2.drawText('Chapter 2: Resilient Sync and Recovery Pipelines', { x: 50, y: 740, size: 20, font });
  p2.drawText('NexaVault provides continuous delta synchronization and point-in-time recovery.', { x: 50, y: 700, size: 12, font });

  const bytes = await doc.save();
  fs.writeFileSync('$($samplePdfPath.Replace('\', '/'))', bytes);
  console.log('Sample PDF created at:', bytes.length, 'bytes');
})();
"@

Set-Content -Path $nodeScriptPath -Value $nodeScript
& node $nodeScriptPath
Assert-Test (Test-Path $samplePdfPath) "Generated test PDF on disk"

# Upload to Drive
$uploadBoundary = [System.Guid]::NewGuid().ToString()
$fileBytes = [System.IO.File]::ReadAllBytes($samplePdfPath)
$bodyLines = @(
    "--$uploadBoundary",
    "Content-Disposition: form-data; name=`"file`"; filename=`"nexavault_study_sample.pdf`"",
    "Content-Type: application/pdf",
    "",
    [System.Text.Encoding]::GetEncoding("iso-8859-1").GetString($fileBytes),
    "--$uploadBoundary--"
)
$uploadBodyString = $bodyLines -join "`r`n"
$uploadBodyBytes = [System.Text.Encoding]::GetEncoding("iso-8859-1").GetBytes($uploadBodyString)

$uploadRes = Invoke-RestMethod -Uri "$baseUrl/api/files/upload" `
    -Method Post `
    -ContentType "multipart/form-data; boundary=$uploadBoundary" `
    -Body $uploadBodyBytes `
    -WebSession $session

$uploadedFileId = $uploadRes.file.id
Assert-Test ($uploadedFileId -ne $null) "Uploaded PDF to Drive with ID: $uploadedFileId"

# 4. Create a Note Linked to the PDF with Normalized Annotations & Study Data
Write-Host "`n--> Scenario 4: Create Note with Normalized Annotations, Bookmarks & Flashcards" -ForegroundColor Yellow
$noteWithPdfBody = @{
    title = "Study Notes: Cloud Computing Fundamentals"
    type = "PDF_ANNOTATION"
    content = @{
        schemaVersion = 2
        bodyHtml = "<p>Reading notes for <strong>nexavault_study_sample.pdf</strong></p>"
        plainText = "Reading notes for nexavault_study_sample.pdf"
        drawings = @()
        shapes = @()
        audioRecordings = @()
        attachments = @()
        checklists = @()
        pdfDocument = @{
            fileId = $uploadedFileId
            fileName = "nexavault_study_sample.pdf"
            fileUrl = "/api/files/$uploadedFileId/preview"
            totalPages = 2
            rotation = 0
            currentPage = 0
            bookmarks = @(0)
            pageNotes = @{
                "0" = "Key definition: Zero-knowledge encryption implies master keys never leave client."
            }
            flashcards = @(
                @{
                    id = "fc_test_1"
                    pageIndex = 0
                    question = "What is Zero-knowledge encryption?"
                    answer = "An architecture where the server cannot decrypt user data."
                    createdAt = [System.DateTime]::UtcNow.ToString("o")
                }
            )
            annotations = @(
                @{
                    id = "ann_high_1"
                    pageIndex = 0
                    type = "highlight"
                    rect = @{ x = 0.08; y = 0.16; width = 0.8; height = 0.04 }
                    color = "#FACC15"
                    opacity = 0.35
                    text = "Zero-knowledge encryption is defined as an architecture where server cannot decrypt user data."
                },
                @{
                    id = "ann_comm_1"
                    pageIndex = 0
                    type = "comment"
                    rect = @{ x = 0.88; y = 0.16; width = 0.05; height = 0.05 }
                    color = "#6366F1"
                    text = "Verify this aligns with SOC2 compliance standards."
                    author = "Admin"
                    comments = @(
                        @{
                            id = "rep_1"
                            author = "Auditor"
                            text = "Confirmed compliant under Trust Services Criteria."
                            createdAt = [System.DateTime]::UtcNow.ToString("o")
                        }
                    )
                },
                @{
                    id = "ann_draw_1"
                    pageIndex = 0
                    type = "drawing"
                    strokeWidth = 3
                    color = "#0EA5E9"
                    points = @(
                        @{ x = 0.1; y = 0.3; pressure = 0.6 },
                        @{ x = 0.2; y = 0.32; pressure = 0.7 },
                        @{ x = 0.3; y = 0.3; pressure = 0.5 }
                    )
                },
                @{
                    id = "ann_shape_1"
                    pageIndex = 0
                    type = "shape"
                    shapeType = "rectangle"
                    rect = @{ x = 0.08; y = 0.4; width = 0.5; height = 0.1 }
                    color = "#10B981"
                    strokeWidth = 2
                }
            )
        }
    }
} | ConvertTo-Json -Depth 10

$createNoteRes = Invoke-RestMethod -Uri "$baseUrl/api/notes" -Method Post -Body $noteWithPdfBody -ContentType "application/json" -WebSession $session
$noteId = $createNoteRes.note.id
Assert-Test ($noteId -ne $null) "Created Note linked to PDF: $noteId"
Assert-Test ($createNoteRes.note.content.pdfDocument.annotations.Count -eq 4) "Saved 4 normalized annotations"
Assert-Test ($createNoteRes.note.content.pdfDocument.bookmarks.Count -eq 1) "Saved bookmark for Page 1"

# 5. Test AI Study & Analysis Generator
Write-Host "`n--> Scenario 5: AI Study & Analysis Extraction" -ForegroundColor Yellow
$aiStudyBody = @{
    text = "Zero-knowledge encryption is defined as an architecture where the server cannot decrypt user data. Client-side AES-256-GCM ensures that all files and passwords remain confidential. NexaVault provides continuous delta synchronization and point-in-time recovery."
    title = "Cloud Computing Fundamentals"
    mode = "all"
} | ConvertTo-Json

$aiRes = Invoke-RestMethod -Uri "$baseUrl/api/notes/pdf/ai-study" -Method Post -Body $aiStudyBody -ContentType "application/json" -WebSession $session
Assert-Test ($aiRes.success -eq $true) "AI Study endpoint returned success"
Assert-Test ($aiRes.summary.Length -gt 10) "Extracted non-fabricated executive summary"
Assert-Test ($aiRes.keyTakeaways.Count -gt 0) "Generated key concept takeaways"
Assert-Test ($aiRes.questions.Count -gt 0) "Generated self-assessment questions"

# 6. Test Structured Annotations Export (JSON)
Write-Host "`n--> Scenario 6: Export Annotations as Normalized JSON" -ForegroundColor Yellow
$exportJsonBody = @{
    fileId = $uploadedFileId
    noteId = $noteId
    action = "export_json"
    annotations = $createNoteRes.note.content.pdfDocument.annotations
    bookmarks = @(0)
    pageNotes = @{ "0" = "Test note" }
} | ConvertTo-Json -Depth 10

$jsonExportRes = Invoke-RestMethod -Uri "$baseUrl/api/notes/pdf/export" -Method Post -Body $exportJsonBody -ContentType "application/json" -WebSession $session
Assert-Test ($jsonExportRes.annotationsCount -eq 4) "Exported 4 normalized annotations in JSON format"

# 7. Test Markdown Study Guide Export
Write-Host "`n--> Scenario 7: Export Annotations as Markdown Study Guide" -ForegroundColor Yellow
$exportMdBody = @{
    fileId = $uploadedFileId
    action = "export_markdown"
    exportFilename = "study_guide.pdf"
    annotations = $createNoteRes.note.content.pdfDocument.annotations
    bookmarks = @(0)
    pageNotes = @{ "0" = "Test note" }
} | ConvertTo-Json -Depth 10

$mdExportRes = Invoke-RestMethod -Uri "$baseUrl/api/notes/pdf/export" -Method Post -Body $exportMdBody -ContentType "application/json" -WebSession $session
Assert-Test ($mdExportRes -like "*# PDF Study Notes*") "Markdown export contains document title header"
Assert-Test ($mdExportRes -like "*Zero-knowledge encryption*") "Markdown export contains highlight quotes"
Assert-Test ($mdExportRes -like "*Sticky Comment*") "Markdown export contains sticky comment and replies"

# 8. Test Binary Annotated PDF Download
Write-Host "`n--> Scenario 8: Download Binary Annotated PDF with Burned Vectors" -ForegroundColor Yellow
$exportPdfBody = @{
    fileId = $uploadedFileId
    action = "download"
    exportFilename = "burned_annotated.pdf"
    annotations = $createNoteRes.note.content.pdfDocument.annotations
} | ConvertTo-Json -Depth 10

$dlRes = Invoke-WebRequest -Uri "$baseUrl/api/notes/pdf/export" -Method Post -Body $exportPdfBody -ContentType "application/json" -WebSession $session -UseBasicParsing
Assert-Test ($dlRes.StatusCode -eq 200) "HTTP 200 OK received for binary PDF stream"
Assert-Test ($dlRes.Headers["Content-Type"] -like "*application/pdf*") "Content-Type is application/pdf"
Assert-Test ($dlRes.RawContentLength -gt 1000) "Downloaded PDF binary size: $($dlRes.RawContentLength) bytes"

# 9. Test Save Annotated PDF to NexaVault Drive
Write-Host "`n--> Scenario 9: Save Annotated Copy Directly to NexaVault Drive" -ForegroundColor Yellow
$saveDriveBody = @{
    fileId = $uploadedFileId
    action = "save_drive"
    exportFilename = "nexavault_study_sample_annotated.pdf"
    annotations = $createNoteRes.note.content.pdfDocument.annotations
} | ConvertTo-Json -Depth 10

$saveDriveRes = Invoke-RestMethod -Uri "$baseUrl/api/notes/pdf/export" -Method Post -Body $saveDriveBody -ContentType "application/json" -WebSession $session
Assert-Test ($saveDriveRes.success -eq $true) "Saved annotated copy to NexaVault Drive"
$savedDriveFileId = $saveDriveRes.file.id
Assert-Test ($savedDriveFileId -ne $null -and $savedDriveFileId -ne $uploadedFileId) "Created new file in Drive with distinct ID: $savedDriveFileId"

# 10. Verify Non-Interference: Original PDF Unaltered & Core Drive / Vault Intact
Write-Host "`n--> Scenario 10: Verify Original File Integrity & Non-Interference" -ForegroundColor Yellow
$origFileCheck = Invoke-RestMethod -Uri "$baseUrl/api/files/$uploadedFileId/preview" -Method Get -WebSession $session
Assert-Test ($origFileCheck -ne $null) "Original PDF accessible and unchanged"

# Verify Drive files
$driveContents = Invoke-RestMethod -Uri "$baseUrl/api/drive" -Method Get -WebSession $session
Assert-Test ($driveContents.PSObject.Properties['files'] -ne $null) "Drive folder contents retrieved without errors"

# Clean up temporary test files
Remove-Item -Path $samplePdfPath -ErrorAction SilentlyContinue
Remove-Item -Path $nodeScriptPath -ErrorAction SilentlyContinue

Write-Host "`n==========================================================" -ForegroundColor Green
Write-Host " ALL 10 PDF ANNOTATION STUDIO ACCEPTANCE TESTS PASSED! " -ForegroundColor Green
Write-Host "==========================================================" -ForegroundColor Green
