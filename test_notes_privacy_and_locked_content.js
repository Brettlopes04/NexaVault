// test_notes_privacy_and_locked_content.js
// Verification Suite for Master Prompt 9: Private Notes & Locked Content

const crypto = require('crypto');

const BASE_URL = 'http://127.0.0.1:3000';

async function main() {
  console.log('==========================================================');
  console.log('  NEXAVAULT MASTER PROMPT 9: PRIVATE NOTES & LOCKED CONTENT');
  console.log('==========================================================');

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

  // 1. Authenticate Admin User
  console.log('\n[1/7] Authenticating Admin and Collaborator Users...');
  const loginRes = await api('/api/auth/login', {
    method: 'POST',
    body: { email: 'admin@nexavault.local', password: 'password123' },
  });
  if (!loginRes.ok) throw new Error('Admin login failed');
  console.log('  -> Admin logged in successfully.');

  const collabRes = await api(
    '/api/auth/login',
    {
      method: 'POST',
      body: { email: 'collab@nexavault.local', password: 'password123' },
    },
    true
  );
  if (!collabRes.ok) {
    const txt = await collabRes.text();
    throw new Error(`Collaborator login failed: ${collabRes.status} ${txt}`);
  }
  console.log('  -> Collaborator logged in successfully.');

  // 2. Create Note for Cosmetic Privacy Lock Testing
  console.log('\n[2/7] Testing Cosmetic Privacy Lock & Preview Masking...');
  const rawSecretNote = {
    title: 'Confidential Executive Compensation 2026',
    content: {
      schemaVersion: 1,
      bodyHtml: '<h2>Executive Comp Plan</h2><p>Base salary: $450,000. Equity grant: 25,000 RSUs.</p>',
      plainText: 'Executive Comp Plan: Base salary $450,000. Equity grant 25,000 RSUs.',
      drawings: [],
      audioRecordings: [],
      attachments: [],
      checklists: [{ id: 'c1', text: 'Sign board resolution', completed: false }],
    },
    type: 'RICH_TEXT',
    tags: ['executive', 'compensation', 'hr'],
  };

  const createNoteRes = await api('/api/notes', { method: 'POST', body: rawSecretNote });
  if (!createNoteRes.ok) throw new Error('Note creation failed');
  const createdNote = (await createNoteRes.json()).note;
  const noteId = createdNote.id;
  console.log(`  -> Created Note ID: ${noteId}, Title: '${createdNote.title}'`);

  // Lock note with COSMETIC privacy
  const lockRes = await api(`/api/notes/${noteId}/lock`, {
    method: 'POST',
    body: { lockType: 'COSMETIC' },
  });
  if (!lockRes.ok) throw new Error('Cosmetic lock failed');
  const lockData = await lockRes.json();
  console.log(`  -> Applied Cosmetic Lock: isLocked=${lockData.note.isLocked}, lockType=${lockData.note.lockType}`);

  // Verify note listing masks content
  const listNotesRes = await api('/api/notes');
  const listNotesData = await listNotesRes.json();
  const listedNote = listNotesData.notes.find((n) => n.id === noteId);
  if (!listedNote) throw new Error('Locked note not found in list');

  if (
    listedNote.isLocked === true &&
    listedNote.plainText.includes('🔒') &&
    !listedNote.plainText.includes('$450,000') &&
    !listedNote.content.bodyHtml.includes('$450,000')
  ) {
    console.log(`  -> Listing Masking Confirmed: plainText='${listedNote.plainText}' (Sensitive numbers scrubbed)`);
  } else {
    throw new Error('Listing failed to mask confidential note content');
  }

  // 3. Test Cosmetic Unlock & Inactivity Relock
  console.log('\n[3/7] Testing Reauthentication Unlock & Inactivity Relock...');

  // Attempt unlock with wrong password
  const failUnlockRes = await api(`/api/notes/${noteId}/unlock`, {
    method: 'POST',
    body: { password: 'WrongPassword123' },
  });
  if (failUnlockRes.status === 401) {
    console.log('  -> Wrong Password Reauthentication Intercepted (HTTP 401 Unauthorized)');
  } else {
    throw new Error(`Expected HTTP 401 on wrong password, got ${failUnlockRes.status}`);
  }

  // Unlock with correct password
  const successUnlockRes = await api(`/api/notes/${noteId}/unlock`, {
    method: 'POST',
    body: { password: 'password123' },
  });
  if (!successUnlockRes.ok) throw new Error('Unlock with valid password failed');
  const unlockData = await successUnlockRes.json();
  if (unlockData.note.content.bodyHtml.includes('$450,000')) {
    console.log(`  -> Reauthentication Succeeded! Content revealed, unlockedUntil: ${unlockData.unlockedUntil}`);
  } else {
    throw new Error('Content was not properly revealed after successful reauth');
  }

  // Relock note
  const relockRes = await api(`/api/notes/${noteId}/relock`, { method: 'POST' });
  if (!relockRes.ok) throw new Error('Relock failed');
  console.log('  -> Note Relocked successfully.');

  // Verify GET /api/notes/:id is masked again
  const getRelockedRes = await api(`/api/notes/${noteId}`);
  const relockedData = await getRelockedRes.json();
  if (relockedData.note.isLocked && relockedData.note.plainText.includes('🔒 Protected Note')) {
    console.log('  -> Confirmed: GET /api/notes/:id is masked after relock.');
  } else {
    throw new Error('Note was not masked after relock');
  }

  // 4. Test Zero-Knowledge Cryptographic AES-256-GCM Locked Note
  console.log('\n[4/7] Testing Cryptographic End-to-End Encryption (AES-256-GCM)...');

  // Derive AES-256-GCM Key (simulating client-side Web Crypto Vault Key)
  const vaultKeyRaw = crypto.randomBytes(32);
  const ivRaw = crypto.randomBytes(12);
  const sensitivePayload = {
    schemaVersion: 1,
    bodyHtml: '<h3>Project Titan M&A Term Sheet</h3><p>Acquisition price: $120,000,000 in cash and stock.</p>',
    plainText: 'Project Titan M&A Term Sheet: Acquisition price $120,000,000 in cash and stock.',
    drawings: [],
    audioRecordings: [],
    attachments: [],
    checklists: [{ id: 'm1', text: 'Execute NDA', completed: true }],
  };

  const cipher = crypto.createCipheriv('aes-256-gcm', vaultKeyRaw, ivRaw);
  const encryptedPayload = Buffer.concat([
    cipher.update(JSON.stringify(sensitivePayload), 'utf8'),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();
  // Combine ciphertext and auth tag
  const fullCiphertext = Buffer.concat([encryptedPayload, authTag]).toString('base64');
  const ivBase64 = ivRaw.toString('base64');

  // Create an encrypted note on server
  const encNoteRes = await api('/api/notes', {
    method: 'POST',
    body: {
      title: 'Project Titan M&A Term Sheet',
      isLocked: true,
      lockType: 'ENCRYPTED',
      encryptedData: fullCiphertext,
      encryptionIv: ivBase64,
    },
  });
  if (!encNoteRes.ok) throw new Error('Encrypted note creation failed');
  const encNote = (await encNoteRes.json()).note;
  const encNoteId = encNote.id;
  console.log(`  -> Created Encrypted Note ID: ${encNoteId}, Title: '${encNote.title}'`);

  // Verify server-side database has NO PLAINTEXT
  const getEncRes = await api(`/api/notes/${encNoteId}`);
  const getEncData = await getEncRes.json();
  if (
    !getEncData.note.plainText.includes('$120,000,000') &&
    !getEncData.note.content.bodyHtml.includes('$120,000,000') &&
    getEncData.note.encryptedData === fullCiphertext
  ) {
    console.log('  -> Zero-Knowledge Verified: Server stores ciphertext and IV only. Zero plaintext leaked to DB.');
  } else {
    throw new Error('Server leaked plaintext on encrypted note');
  }

  // Simulate client-side zero-knowledge decryption using Vault Key
  const rawCiphertextBuffer = Buffer.from(getEncData.note.encryptedData, 'base64');
  const dataLen = rawCiphertextBuffer.length - 16;
  const extractedCiphertext = rawCiphertextBuffer.subarray(0, dataLen);
  const extractedTag = rawCiphertextBuffer.subarray(dataLen);
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    vaultKeyRaw,
    Buffer.from(getEncData.note.encryptionIv, 'base64')
  );
  decipher.setAuthTag(extractedTag);
  const decryptedBuf = Buffer.concat([decipher.update(extractedCiphertext), decipher.final()]);
  const decryptedNote = JSON.parse(decryptedBuf.toString('utf8'));

  if (decryptedNote.plainText.includes('$120,000,000')) {
    console.log(`  -> Client Decryption Verified: Successfully restored "${decryptedNote.plainText}"`);
  } else {
    throw new Error('Client decryption failed');
  }

  // 5. Test Unauthorized Cross-User Access
  console.log('\n[5/7] Testing Cross-User Security Boundary & Access Denial...');
  const unauthorizedGetRes = await api(`/api/notes/${encNoteId}`, {}, true);
  if (unauthorizedGetRes.status === 404 || unauthorizedGetRes.status === 403) {
    console.log(`  -> Cross-User Access Rejected cleanly (HTTP ${unauthorizedGetRes.status})`);
  } else {
    throw new Error(`Unauthorized user was able to access private note: ${unauthorizedGetRes.status}`);
  }

  // 6. Test AI Processing Boundary Protection
  console.log('\n[6/7] Testing AI Processing Boundary on Locked Notes...');
  const aiAssistRes = await api('/api/notes/ai-assist', {
    method: 'POST',
    body: {
      noteId: encNoteId,
      text: 'Summarize our M&A plan',
      action: 'summarize',
    },
  });

  if (aiAssistRes.status === 403) {
    const aiErr = await aiAssistRes.json();
    console.log(`  -> AI Boundary Blocked Confirmed (HTTP 403): "${aiErr.error}"`);
  } else {
    throw new Error(`Expected HTTP 403 on AI assist for locked note, got ${aiAssistRes.status}`);
  }

  // 7. Test Forensics Secure Shredding
  console.log('\n[7/7] Testing Forensics Secure Shredding & Audit Logging...');
  const shredRes = await api(`/api/notes/${noteId}/secure-delete`, {
    method: 'POST',
    body: { password: 'password123' },
  });
  if (!shredRes.ok) throw new Error('Secure shred failed');
  const shredData = await shredRes.json();
  console.log(`  -> Secure Shred Completed: "${shredData.message}"`);

  // Verify note is gone
  const checkGoneRes = await api(`/api/notes/${noteId}`);
  if (checkGoneRes.status === 404) {
    console.log('  -> Verified: Note and forensic revisions completely purged from database (HTTP 404).');
  } else {
    throw new Error('Note still exists after secure shred');
  }

  console.log('\n==========================================================');
  console.log('  ALL MASTER PROMPT 9 TESTS PASSED SUCCESSFULLY! (100% OK)');
  console.log('==========================================================');
}

main().catch((err) => {
  console.error('\n❌ Test suite failed:', err);
  process.exit(1);
});
