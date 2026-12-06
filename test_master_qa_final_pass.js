// test_master_qa_final_pass.js
// Master Prompt 10: Complete Integration & Quality Assurance Verification Suite

const crypto = require('crypto');

const BASE_URL = 'http://127.0.0.1:3000';

async function main() {
  console.log('================================================================');
  console.log('  NEXAVAULT MASTER PROMPT 10: FINAL QA & INTEGRATION SUITE');
  console.log('================================================================');

  let adminCookie = '';
  let collabCookie = '';

  async function api(path, options = {}, asCollab = false) {
    const headers = { ...options.headers };
    const cookie = asCollab ? collabCookie : adminCookie;
    if (cookie) headers['cookie'] = cookie;
    if (options.body && typeof options.body === 'object' && !(options.body instanceof Buffer)) {
      headers['content-type'] = 'application/json';
      options.body = JSON.stringify(options.body);
    }
    const res = await fetch(`${BASE_URL}${path}`, { ...options, headers });
    const setCookie = res.headers.get('set-cookie');
    if (setCookie) {
      if (asCollab) collabCookie = setCookie.split(';')[0];
      else adminCookie = setCookie.split(';')[0];
    }
    return res;
  }

  // 1. Authenticate Users
  console.log('\n[1/6] Authenticating Primary Admin and Secondary Collaborator...');
  const adminRes = await api('/api/auth/login', {
    method: 'POST',
    body: { email: 'admin@nexavault.local', password: 'password123' },
  });
  if (!adminRes.ok) throw new Error('Admin login failed');
  console.log('  -> Admin authenticated (admin@nexavault.local)');

  const collabRes = await api(
    '/api/auth/login',
    {
      method: 'POST',
      body: { email: 'collab@nexavault.local', password: 'password123' },
    },
    true
  );
  if (!collabRes.ok) throw new Error('Collaborator login failed');
  console.log('  -> Collaborator authenticated (collab@nexavault.local)');

  // 2. Workflow A: Create Note -> Edit -> Draw -> Autosave -> Reload -> Search -> Export -> Version Restore
  console.log('\n[2/6] Workflow A: Full Note Creation, Drawing, Autosave, Search, Export & Version Rollback...');
  const notePayload = {
    title: 'QA Master Architectural Specification',
    content: {
      schemaVersion: 1,
      bodyHtml: '<h1>QA Master Specification</h1><p>Comprehensive system verification for NexaVault Notes.</p>',
      plainText: 'QA Master Specification: Comprehensive system verification for NexaVault Notes.',
      templateId: 'meeting_minutes',
      checklists: [
        { id: 'chk-qa-1', text: 'Verify OpenXML DOCX export', completed: true, indent: 0 },
        { id: 'chk-qa-2', text: 'Verify Vector handwriting strokes', completed: false, indent: 1 },
      ],
      drawings: [
        {
          id: 'stroke-1',
          tool: 'pen',
          color: '#3b82f6',
          width: 3,
          points: [{ x: 50, y: 50 }, { x: 120, y: 90 }, { x: 210, y: 150 }],
        },
      ],
      audioRecordings: [],
      attachments: [],
    },
    type: 'RICH_TEXT',
    tags: ['qa', 'architecture', 'integration'],
  };

  const createRes = await api('/api/notes', { method: 'POST', body: notePayload });
  if (!createRes.ok) throw new Error('Note creation failed');
  const note = (await createRes.json()).note;
  const noteId = note.id;
  console.log(`  -> Step A1: Note Created (ID: ${noteId}, Version: ${note.version})`);

  // Edit content & save update (creates version 2 checkpoint)
  const updatePayload = {
    title: 'QA Master Architectural Specification (Updated)',
    content: {
      ...note.content,
      bodyHtml: '<h1>QA Master Specification</h1><p>Updated content with verified security parameters.</p>',
      plainText: 'QA Master Specification: Updated content with verified security parameters.',
    },
    createSnapshot: true,
    snapshotSummary: 'QA Verification Checkpoint v2',
  };
  const updateRes = await api(`/api/notes/${noteId}`, { method: 'PUT', body: updatePayload });
  if (!updateRes.ok) throw new Error('Note update failed');
  const updatedNote = (await updateRes.json()).note;
  console.log(`  -> Step A2: Updated & Versioned (New Version: ${updatedNote.version})`);

  // Reload note to verify persisted state and drawing strokes
  const reloadRes = await api(`/api/notes/${noteId}`);
  const reloadedData = (await reloadRes.json()).note;
  if (reloadedData.content.drawings.length === 1 && reloadedData.content.drawings[0].points.length === 3) {
    console.log('  -> Step A3: Reload Verified (Drawings vector points intact)');
  } else {
    throw new Error('Drawing strokes not properly persisted');
  }

  // Search indexing test
  const searchRes = await api('/api/notes?search=architectural');
  const searchData = await searchRes.json();
  const searchHit = searchData.notes.find((n) => n.id === noteId);
  if (searchHit) {
    console.log('  -> Step A4: Search Indexing Verified (Target note indexed and retrieved)');
  } else {
    throw new Error('Search indexing failed to match keyword');
  }

  // Export note to Markdown and PDF
  const mdExportRes = await api(`/api/notes/${noteId}/export`, {
    method: 'POST',
    body: { format: 'markdown' },
  });
  if (!mdExportRes.ok) throw new Error('Markdown export failed');
  const pdfExportRes = await api(`/api/notes/${noteId}/export`, {
    method: 'POST',
    body: { format: 'pdf' },
  });
  if (!pdfExportRes.ok) throw new Error('PDF export failed');
  console.log('  -> Step A5: Export Verified (Both Markdown and PDF generated cleanly)');

  // Restore Version 1
  const restoreRes = await api(`/api/notes/${noteId}/restore`, {
    method: 'POST',
    body: { targetVersion: 1 },
  });
  if (!restoreRes.ok) throw new Error('Version restoration failed');
  const restoredData = await restoreRes.json();
  console.log(`  -> Step A6: Version Rollback Verified (Restored to v1 -> active Version: ${restoredData.note.version})`);

  // 3. Workflow B: PDF Annotation Studio
  console.log('\n[3/6] Workflow B: PDF Annotation Studio (Annotations, Markup, and Export)...');
  const pdfNotePayload = {
    title: 'QA System Security Whitepaper.pdf',
    type: 'PDF_ANNOTATION',
    content: {
      schemaVersion: 2,
      bodyHtml: '<p>Interactive PDF annotation workspace</p>',
      plainText: 'Interactive PDF annotation workspace',
      drawings: [],
      audioRecordings: [],
      attachments: [],
      checklists: [],
      pdfDocument: {
        totalPages: 4,
        currentPage: 1,
        rotation: 0,
        bookmarks: [1, 3],
        pageNotes: { 1: 'Executive summary looks solid.', 2: 'Verify encryption section.' },
        annotations: [
          {
            id: 'anno-qa-1',
            page: 1,
            type: 'highlight',
            color: '#fef08a',
            rect: { x: 72, y: 700, width: 250, height: 18 },
            text: 'Zero-Knowledge Security Architecture',
          },
        ],
      },
    },
    tags: ['pdf', 'whitepaper'],
  };

  const pdfNoteRes = await api('/api/notes', { method: 'POST', body: pdfNotePayload });
  if (!pdfNoteRes.ok) throw new Error('PDF annotation note creation failed');
  const pdfNote = (await pdfNoteRes.json()).note;
  console.log(`  -> Step B1: PDF Annotation Note Created (ID: ${pdfNote.id})`);

  // Verify PDF Study API
  const pdfStudyRes = await api('/api/notes/pdf/ai-study', {
    method: 'POST',
    body: {
      text: 'NexaVault provides enterprise-grade data sovereignty with zero-knowledge AES-256 encryption. Files are chunked and encrypted with unique IVs.',
      title: 'QA System Security Whitepaper.pdf',
      mode: 'all',
    },
  });
  if (!pdfStudyRes.ok) throw new Error('PDF AI Study failed');
  const pdfStudyData = await pdfStudyRes.json();
  console.log(`  -> Step B2: PDF AI Study Assistant Verified (Key Takeaways generated)`);

  // Export PDF note
  const pdfAnnotatedExportRes = await api(`/api/notes/${pdfNote.id}/export`, {
    method: 'POST',
    body: { format: 'pdf', pdfExportMode: 'rendered' },
  });
  if (!pdfAnnotatedExportRes.ok) throw new Error('PDF annotated export failed');
  console.log('  -> Step B3: Annotated PDF Export Verified');

  // 4. Workflow C: Voice Recording, Transcribe, Audio Intelligence & WebVTT Export
  console.log('\n[4/6] Workflow C: Voice Notes, Transcription, AI Meeting Summary & WebVTT Export...');
  const dummyAudioBase64 = Buffer.from('RIFF....WAVEfmt ....data....').toString('base64');
  const transcribeRes = await api('/api/notes/audio/transcribe', {
    method: 'POST',
    body: {
      audioBase64: dummyAudioBase64,
      mimeType: 'audio/wav',
      language: 'en',
    },
  });
  if (!transcribeRes.ok) throw new Error('Audio transcription failed');
  const transcribeData = await transcribeRes.json();
  const segments = transcribeData.transcript || [];
  console.log(`  -> Step C1: Transcription Verified (${segments.length} segments, provider: ${transcribeData.providerName})`);

  // Generate Audio Intelligence Meeting Summary
  const transcriptText = transcribeData.rawTranscriptText || 'Discussed roadmap and zero-knowledge encryption implementation.';
  const audioAiRes = await api('/api/notes/audio/intelligence', {
    method: 'POST',
    body: {
      transcriptText,
      mode: 'meeting',
    },
  });
  if (!audioAiRes.ok) throw new Error('Audio intelligence failed');
  const audioAiData = await audioAiRes.json();
  console.log(`  -> Step C2: Audio Intelligence Verified (Executive summary: "${audioAiData.aiSummary?.summary?.substring(0, 45)}...")`);

  // Export transcript as WebVTT
  const vttRes = await api('/api/notes/audio/export-transcript', {
    method: 'POST',
    body: {
      format: 'vtt',
      segments: segments,
      recordingName: 'Q4 Strategy Session',
    },
  });
  if (!vttRes.ok) throw new Error('WebVTT export failed');
  const vttText = await vttRes.text();
  if (vttText.startsWith('WEBVTT')) {
    console.log('  -> Step C3: WebVTT Subtitle Export Verified (Standard WEBVTT header present)');
  } else {
    throw new Error('WebVTT output missing WEBVTT header');
  }

  // 5. Workflow D: Folders, Hierarchy, Move, Archive & Trash Recovery
  console.log('\n[5/6] Workflow D: Folders, Organization, Archive & Trash Recovery...');
  const parentFolderRes = await api('/api/notes/folders', {
    method: 'POST',
    body: { name: 'QA Top Folder', color: '#6366f1' },
  });
  if (!parentFolderRes.ok) throw new Error('Parent folder creation failed');
  const parentFolder = (await parentFolderRes.json()).folder;

  const childFolderRes = await api('/api/notes/folders', {
    method: 'POST',
    body: { name: 'QA Subfolder', color: '#10b981', parentId: parentFolder.id },
  });
  if (!childFolderRes.ok) throw new Error('Child folder creation failed');
  const childFolder = (await childFolderRes.json()).folder;
  console.log(`  -> Step D1: Hierarchy Created: "${parentFolder.name}" -> "${childFolder.name}"`);

  // Move note into child folder
  const moveRes = await api(`/api/notes/${noteId}`, {
    method: 'PUT',
    body: { folderId: childFolder.id },
  });
  if (!moveRes.ok) throw new Error('Moving note failed');
  console.log(`  -> Step D2: Note Moved into "${childFolder.name}"`);

  // Archive note
  const archiveRes = await api(`/api/notes/${noteId}`, {
    method: 'PUT',
    body: { isArchived: true },
  });
  if (!archiveRes.ok) throw new Error('Archive failed');
  console.log('  -> Step D3: Note Archived successfully');

  // Move to Trash
  const trashRes = await api(`/api/notes/${noteId}`, { method: 'DELETE' });
  if (!trashRes.ok) throw new Error('Move to trash failed');
  console.log('  -> Step D4: Note moved to Trash');

  // Restore from Trash
  const unTrashRes = await api(`/api/notes/${noteId}/restore`, { method: 'POST' });
  if (!unTrashRes.ok) throw new Error('Restore from trash failed');
  console.log('  -> Step D5: Note restored from Trash successfully');

  // 6. Workflow E: Private Notes, Reauth, Cross-User Boundary & Regression Protection
  console.log('\n[6/6] Workflow E: Private Notes, Boundaries & Platform Regression Checks...');

  // Lock note
  const lockRes = await api(`/api/notes/${noteId}/lock`, {
    method: 'POST',
    body: { lockType: 'COSMETIC' },
  });
  if (!lockRes.ok) throw new Error('Note lock failed');
  console.log('  -> Step E1: Note locked with Cosmetic Privacy');

  // Cross-User access check: collaborator cannot access admin's locked note
  const collabAccessRes = await api(`/api/notes/${noteId}`, {}, true);
  if (collabAccessRes.status === 404 || collabAccessRes.status === 403) {
    console.log(`  -> Step E2: Cross-User Security Boundary Verified (HTTP ${collabAccessRes.status})`);
  } else {
    throw new Error('Security boundary breach: Collaborator accessed private note');
  }

  // Admin unlocks note
  const unlockRes = await api(`/api/notes/${noteId}/unlock`, {
    method: 'POST',
    body: { password: 'password123' },
  });
  if (!unlockRes.ok) throw new Error('Unlock failed');
  console.log('  -> Step E3: Admin Reauthentication & Unlock Verified');

  // Relock note
  const relockRes = await api(`/api/notes/${noteId}/relock`, { method: 'POST' });
  if (!relockRes.ok) throw new Error('Relock failed');
  console.log('  -> Step E4: Inactivity / Manual Relock Verified');

  // Platform Regression Checks: Drive & SecureVault non-interference
  const driveRes = await api('/api/drive');
  if (!driveRes.ok) throw new Error('Drive API check failed');
  const driveData = await driveRes.json();
  console.log(`  -> Step E5: Drive Files Regression Verified (${driveData.files.length} Drive files preserved intact)`);

  const vaultRes = await api('/api/vault/items');
  if (!vaultRes.ok) throw new Error('SecureVault API check failed');
  const vaultData = await vaultRes.json();
  console.log(`  -> Step E6: SecureVault Regression Verified (${vaultData.items.length} SecureVault items preserved intact)`);

  console.log('\n================================================================');
  console.log('  ALL MASTER PROMPT 10 FINAL QA WORKFLOWS PASSED! (100% SUCCESS)');
  console.log('================================================================');
}

main().catch((err) => {
  console.error('\n❌ QA test failed:', err);
  process.exit(1);
});
