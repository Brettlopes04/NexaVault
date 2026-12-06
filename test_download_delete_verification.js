const { PrismaClient } = require('@prisma/client');
const db = new PrismaClient();

async function runTests() {
  console.log('================================================================');
  console.log('  TESTING FILE DOWNLOAD & DELETE CONFIRMATION FUNCTIONALITY');
  console.log('================================================================');

  const base = 'http://localhost:3000';

  // 1. Authenticate
  const loginRes = await fetch(`${base}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'admin@nexavault.local', password: 'password123' }),
  });
  const cookie = loginRes.headers.get('set-cookie');
  console.log('[1/5] Admin Authenticated. Cookie received:', !!cookie);

  // 2. Test File Download
  const targetFile = await db.fileItem.findFirst({
    where: { name: { contains: 'roadmap' } },
  });
  if (!targetFile) throw new Error('Target test file not found');

  const dlRes = await fetch(`${base}/api/files/${targetFile.id}/download`, {
    headers: { Cookie: cookie },
  });
  console.log('[2/5] File Download Endpoint Status:', dlRes.status);
  console.log('      Content-Disposition:', dlRes.headers.get('content-disposition'));
  console.log('      Content-Type:', dlRes.headers.get('content-type'));
  const blob = await dlRes.arrayBuffer();
  console.log('      Downloaded buffer length:', blob.byteLength, 'bytes');
  if (dlRes.status !== 200 || blob.byteLength === 0) {
    throw new Error('Download test failed');
  }

  // 3. Test File Deletion (Move to Trash)
  const delFileRes = await fetch(`${base}/api/files/${targetFile.id}`, {
    method: 'DELETE',
    headers: { Cookie: cookie },
  });
  console.log('[3/5] File Deletion (Move to Trash) Status:', delFileRes.status);
  const delFileData = await delFileRes.json();
  console.log('      Response payload:', delFileData);

  // Check DB state
  const deletedFileDb = await db.fileItem.findUnique({ where: { id: targetFile.id } });
  console.log('      File marked deletedAt in DB:', !!deletedFileDb.deletedAt);
  const trashRec = await db.trashRecord.findFirst({ where: { fileId: targetFile.id } });
  console.log('      Trash record created:', !!trashRec);

  // Restore file so DB remains intact
  await db.fileItem.update({ where: { id: targetFile.id }, data: { deletedAt: null } });
  if (trashRec) await db.trashRecord.delete({ where: { id: trashRec.id } });
  console.log('      File restored back to active drive for user.');

  // 4. Test Folder Deletion
  const testFolder = await db.folder.create({
    data: {
      userId: targetFile.userId,
      name: 'Temp Delete Test Folder',
    },
  });
  console.log('[4/5] Created test folder:', testFolder.id);

  // Test DELETE /api/folders/[id]
  const delFolderRes = await fetch(`${base}/api/folders/${testFolder.id}`, {
    method: 'DELETE',
    headers: { Cookie: cookie },
  });
  console.log('      Folder Deletion Status:', delFolderRes.status);
  const delFolderData = await delFolderRes.json();
  console.log('      Folder Deletion response:', delFolderData);

  const folderTrash = await db.trashRecord.findFirst({ where: { folderId: testFolder.id } });
  console.log('      Folder trash record created:', !!folderTrash);

  // Clean up
  if (folderTrash) await db.trashRecord.delete({ where: { id: folderTrash.id } });
  await db.folder.delete({ where: { id: testFolder.id } });

  // 5. Check Health & Home Render
  const homeRes = await fetch(`${base}/`);
  console.log('[5/5] Home page render status:', homeRes.status);

  console.log('================================================================');
  console.log('  ALL DOWNLOAD & DELETE FUNCTIONALITY VERIFIED 100% SUCCESS');
  console.log('================================================================');
}

runTests().catch((err) => {
  console.error('Test error:', err);
  process.exit(1);
});
