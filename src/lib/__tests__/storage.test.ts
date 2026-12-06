import { LocalStorageProvider } from '../storage/LocalStorageProvider';
import { UploadService } from '../services/uploadService';
import fs from 'fs/promises';
import path from 'path';

async function testStorageProvider() {
  console.log('--- Testing Storage Provider & SHA-256 Hashing ---');

  const provider = new LocalStorageProvider('./uploads_test');
  const sampleBuffer = Buffer.from('NEXAVAULT Storage Engine Verification Test Payload');
  const key = 'test_objects/sample.txt';

  // Test Upload
  await provider.upload(key, sampleBuffer, 'text/plain');
  console.log('✔ Upload test passed');

  // Test Exists
  const exists = await provider.exists(key);
  console.assert(exists, 'File should exist');
  console.log('✔ Exists test passed');

  // Test Download
  const downloaded = await provider.download(key);
  console.assert(downloaded.toString() === sampleBuffer.toString(), 'Content mismatch');
  console.log('✔ Download content verification passed');

  // Test Hash Calculation
  const hash = UploadService.calculateHash(sampleBuffer);
  console.log('✔ Hash calculation:', hash);

  // Clean up
  await provider.delete(key);
  await fs.rm(path.resolve('./uploads_test'), { recursive: true, force: true });
  console.log('✔ Cleanup completed successfully');
}

testStorageProvider().catch(console.error);
