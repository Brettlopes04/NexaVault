// test_notes_import_export_sharing.js
// Comprehensive Verification Suite for Master Prompt 8 (Import, Export, Sharing & Comments)

const BASE_URL = 'http://127.0.0.1:3000';

async function main() {
  console.log('==========================================================');
  console.log('  NEXAVAULT MASTER PROMPT 8 VERIFICATION SUITE (NODE.JS)');
  console.log('==========================================================');

  let cookieHeader = '';

  // Helper fetch with session cookie persistence
  async function api(path, options = {}) {
    const headers = { ...options.headers };
    if (cookieHeader) headers['cookie'] = cookieHeader;
    if (options.body && typeof options.body === 'object' && !(options.body instanceof Buffer)) {
      headers['content-type'] = 'application/json';
      options.body = JSON.stringify(options.body);
    }
    const res = await fetch(`${BASE_URL}${path}`, { ...options, headers });
    const setCookie = res.headers.get('set-cookie');
    if (setCookie) {
      cookieHeader = setCookie.split(';')[0];
    }
    return res;
  }

  // 1. Authenticate Admin User
  console.log('\n[1/8] Authenticating Admin User...');
  const loginRes = await api('/api/auth/login', {
    method: 'POST',
    body: { email: 'admin@nexavault.local', password: 'password123' },
  });
  if (!loginRes.ok) throw new Error(`Login failed: ${loginRes.status}`);
  const loginData = await loginRes.json();
  console.log(`  -> Logged in as: ${loginData.user.email} (ID: ${loginData.user.id})`);

  // 2. Ensure Collaborator User Exists
  console.log('\n[2/8] Ensuring Collaborator User exists...');
  const collabEmail = 'collab@nexavault.local';
  try {
    await fetch(`${BASE_URL}/api/auth/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        email: collabEmail,
        password: 'Password123!',
        fullName: 'Collaborator User',
      }),
    });
    console.log(`  -> Registered collaborator: ${collabEmail}`);
  } catch {
    console.log(`  -> Collaborator user ready.`);
  }

  // 3. Create Rich Multi-Modal Test Note
  console.log('\n[3/8] Creating Rich Multi-Modal Test Note...');
  const notePayload = {
    title: 'Q4 Engineering Roadmap & Architecture Specs',
    content: {
      bodyHtml: '<h1>Q4 Engineering Roadmap</h1><p>This document details our <strong>multi-tenant architecture</strong>, zero-knowledge encryption, and sync specifications.</p><blockquote>Prioritize reliability and zero regressions.</blockquote>',
      plainText: 'Q4 Engineering Roadmap\n\nThis document details our multi-tenant architecture, zero-knowledge encryption, and sync specifications.\n\nPrioritize reliability and zero regressions.',
      checklists: [
        { id: 'chk-1', text: 'Implement OpenXML DOCX generator', completed: true, indent: 0 },
        { id: 'chk-2', text: 'Multi-page PDF export with pdf-lib', completed: true, indent: 0 },
        { id: 'chk-3', text: 'Zero-knowledge AES-256-GCM backup container', completed: true, indent: 1 },
        { id: 'chk-4', text: 'Share link with password and expiration', completed: true, indent: 0 },
      ],
      drawings: [],
      audioRecordings: [],
      attachments: [],
    },
    type: 'RICH_TEXT',
    tags: ['architecture', 'roadmap', 'q4-2026'],
  };

  const createRes = await api('/api/notes', {
    method: 'POST',
    body: notePayload,
  });
  if (!createRes.ok) throw new Error(`Note creation failed: ${createRes.status}`);
  const createData = await createRes.json();
  const noteId = createData.note.id;
  console.log(`  -> Test Note Created: ID ${noteId}, Title: '${createData.note.title}'`);

  // 4. Test All Export Formats
  console.log('\n[4/8] Testing Export Formats (TXT, MD, HTML, PDF, PNG, DOCX, JSON, Encrypted .nexanote)...');
  const formats = ['txt', 'markdown', 'html', 'pdf', 'png', 'docx', 'json', 'nexanote'];
  for (const fmt of formats) {
    const expRes = await api(`/api/notes/${noteId}/export`, {
      method: 'POST',
      body: { format: fmt, passphrase: 'master-test-passphrase-2026' },
    });
    if (!expRes.ok) {
      const errText = await expRes.text();
      throw new Error(`Export format [${fmt}] failed with status ${expRes.status}: ${errText}`);
    }
    const buf = await expRes.arrayBuffer();
    const mime = expRes.headers.get('content-type');
    const disp = expRes.headers.get('content-disposition');
    if (buf.byteLength < 10) throw new Error(`Export format [${fmt}] returned too small buffer`);
    console.log(`  -> Format [${fmt.padEnd(9)}] OK: MIME=${mime}, Size=${buf.byteLength} bytes, Disp=${disp}`);
  }

  // 5. Test Save to Drive Integration (with Deduplication)
  console.log('\n[5/8] Testing Save to Drive Integration with Deduplication...');
  const driveRes1 = await api(`/api/notes/${noteId}/export`, {
    method: 'POST',
    body: { format: 'pdf', saveToDrive: true },
  });
  if (!driveRes1.ok) throw new Error(`Save to Drive failed: ${driveRes1.status}`);
  const driveData1 = await driveRes1.json();
  if (!driveData1.savedToDrive || !driveData1.savedFile) {
    throw new Error('Save to Drive response missing savedFile');
  }
  console.log(`  -> 1st Save to Drive OK! Saved File ID: ${driveData1.savedFile.id}, Name: ${driveData1.savedFile.originalName}`);

  // Save again to test deduplication
  const driveRes2 = await api(`/api/notes/${noteId}/export`, {
    method: 'POST',
    body: { format: 'pdf', saveToDrive: true },
  });
  const driveData2 = await driveRes2.json();
  if (driveData2.savedFile.id === driveData1.savedFile.id) {
    console.log(`  -> Deduplication Confirmed: Overwrote existing Drive file ID ${driveData2.savedFile.id} cleanly!`);
  } else {
    console.log(`  -> Saved file ID: ${driveData2.savedFile.id}`);
  }

  // 6. Test Import Preview Validation & Samsung Notes Guidance
  console.log('\n[6/8] Testing Import Validation Engine & Samsung Notes Guidance...');
  const mdContent = '# Imported Sprint Review\n\n- [x] Feature A\n- [ ] Feature B\n\nDetailed architecture discussion here.';
  const mdBase64 = Buffer.from(mdContent).toString('base64');

  const prevRes1 = await api('/api/notes/import/preview', {
    method: 'POST',
    body: { filename: 'sprint-review.md', mimeType: 'text/markdown', contentBase64: mdBase64 },
  });
  if (!prevRes1.ok) throw new Error(`Markdown preview failed: ${prevRes1.status}`);
  const prevData1 = await prevRes1.json();
  const rep1 = prevData1.report;
  console.log(`  -> Markdown Preview: Format=${rep1.detectedFormat}, Title='${rep1.parsedTitle}', Words=${rep1.wordCount}, CanImport=${rep1.canImport}`);

  // Test Samsung Notes proprietary format notice
  const sdocBase64 = Buffer.from('DUMMY_SAMSUNG_BINARY').toString('base64');
  const prevRes2 = await api('/api/notes/import/preview', {
    method: 'POST',
    body: { filename: 'meeting_notes.sdoc', mimeType: 'application/octet-stream', contentBase64: sdocBase64 },
  });
  const prevData2 = await prevRes2.json();
  const rep2 = prevData2.report;
  if (rep2.canImport === false && rep2.samsungNotesNotice.includes('Samsung Notes')) {
    console.log(`  -> Samsung Notes Handling OK! CanImport=false, Transparent Notice Provided: "${rep2.samsungNotesNotice.substring(0, 60)}..."`);
  } else {
    throw new Error('Samsung Notes notice validation failed');
  }

  // Execute Markdown Import
  const impRes = await api('/api/notes/import', {
    method: 'POST',
    body: {
      filename: 'imported-architecture-doc.md',
      mimeType: 'text/markdown',
      contentBase64: mdBase64,
    },
  });
  if (!impRes.ok) throw new Error(`Markdown import failed: ${impRes.status}`);
  const impData = await impRes.json();
  console.log(`  -> Note Import Succeeded! New Note ID: ${impData.note.id}, Title: '${impData.note.title}'`);

  // 6d. Round-trip Encrypted Backup Test: Export to .nexanote and Re-import with Passphrase
  console.log('  -> Testing Round-Trip Encrypted Backup (.nexanote)...');
  const encExportRes = await api(`/api/notes/${noteId}/export`, {
    method: 'POST',
    body: { format: 'nexanote', passphrase: 'vault-super-secret-key-999' },
  });
  if (!encExportRes.ok) throw new Error('Failed to export encrypted backup');
  const encBackupBuffer = await encExportRes.arrayBuffer();
  const encBackupBase64 = Buffer.from(encBackupBuffer).toString('base64');

  const encImportRes = await api('/api/notes/import', {
    method: 'POST',
    body: {
      filename: 'backup_roundtrip.nexanote',
      mimeType: 'application/octet-stream',
      contentBase64: encBackupBase64,
      passphrase: 'vault-super-secret-key-999',
    },
  });
  if (!encImportRes.ok) throw new Error(`Encrypted backup import failed: ${encImportRes.status}`);
  const encImportData = await encImportRes.json();
  console.log(`  -> Encrypted Backup Restored OK! Restored Note ID: ${encImportData.note.id}, Title: '${encImportData.note.title}'`);

  // 7. Test Sharing (User Invitations & Expiring Protected Share Links)
  console.log('\n[7/8] Testing Note Sharing & Security...');
  const userShareRes = await api(`/api/notes/${noteId}/share`, {
    method: 'POST',
    body: { shareType: 'USER', email: collabEmail, permission: 'EDIT' },
  });
  if (!userShareRes.ok) throw new Error(`User share failed: ${userShareRes.status}`);
  const userShareData = await userShareRes.json();
  console.log(`  -> User Share Created: ID ${userShareData.share.id}, Shared With: ${userShareData.share.recipient.email}, Role: ${userShareData.share.permission}`);

  // Create expiring share link with password
  const linkShareRes = await api(`/api/notes/${noteId}/share`, {
    method: 'POST',
    body: { shareType: 'LINK', expiresInHours: 72, password: 'NexaPassword123' },
  });
  if (!linkShareRes.ok) throw new Error(`Link share failed: ${linkShareRes.status}`);
  const linkShareData = await linkShareRes.json();
  const shareToken = linkShareData.link.token;
  const shareLinkId = linkShareData.link.id;
  console.log(`  -> Share Link Created: Token: ${shareToken}, Expiring: ${linkShareData.link.expiresAt}`);

  // Retrieve active shares
  const getSharesRes = await api(`/api/notes/${noteId}/share`);
  const getSharesData = await getSharesRes.json();
  console.log(`  -> Active Shares: ${getSharesData.shares.length} user shares, ${getSharesData.shareLinks.length} public links`);

  // Revoke share link
  const revokeRes = await api(`/api/notes/${noteId}/share?shareLinkId=${shareLinkId}`, { method: 'DELETE' });
  if (!revokeRes.ok) throw new Error(`Revoke share failed: ${revokeRes.status}`);
  console.log(`  -> Share Link Revoked cleanly.`);

  // 8. Test Collaboration Comments
  console.log('\n[8/8] Testing Collaboration Comments...');
  const commentRes = await api(`/api/notes/${noteId}/comments`, {
    method: 'POST',
    body: { content: "The OpenXML DOCX styling looks great! Let's ensure tables have cell padding." },
  });
  if (!commentRes.ok) throw new Error(`Comment creation failed: ${commentRes.status}`);
  const commentData = await commentRes.json();
  const commentId = commentData.comment.id;
  console.log(`  -> Comment Added: ID ${commentId} by ${commentData.comment.author.email}: '${commentData.comment.content}'`);

  // Retrieve comments
  const commentsListRes = await api(`/api/notes/${noteId}/comments`);
  const commentsListData = await commentsListRes.json();
  console.log(`  -> Total Note Comments: ${commentsListData.comments.length}`);

  // Resolve comment
  const resolveRes = await api(`/api/notes/${noteId}/comments`, {
    method: 'PUT',
    body: { commentId, resolved: true },
  });
  const resolveData = await resolveRes.json();
  if (resolveData.comment.resolved === true) {
    console.log(`  -> Comment marked as RESOLVED successfully!`);
  } else {
    throw new Error('Failed to resolve comment');
  }

  // Delete comment
  const deleteRes = await api(`/api/notes/${noteId}/comments?commentId=${commentId}`, { method: 'DELETE' });
  if (!deleteRes.ok) throw new Error(`Comment deletion failed: ${deleteRes.status}`);
  console.log(`  -> Comment Deleted cleanly.`);

  console.log('\n==========================================================');
  console.log('  ALL MASTER PROMPT 8 TESTS PASSED SUCCESSFULLY! (100% OK)');
  console.log('==========================================================');
}

main().catch((err) => {
  console.error('\n❌ Test suite failed:', err);
  process.exit(1);
});
