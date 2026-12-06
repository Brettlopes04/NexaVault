/**
 * NexaVault Authenticated Encryption and Key Recovery Engine for Backups
 *
 * Implements AES-256-GCM with PBKDF2-HMAC-SHA256 key derivation.
 * Employs a dedicated backup passphrase or recovery key, strictly distinct
 * from the user's master password.
 */

import crypto from 'crypto';

const MAGIC_HEADER = Buffer.from('NEXABACKUP_V1'); // 13 bytes
const SALT_LENGTH = 16;
const IV_LENGTH = 12;
const TAG_LENGTH = 16;
const PBKDF2_ITERATIONS = 100000;
const KEY_LENGTH = 32; // 256 bits

export class BackupCrypto {
  /**
   * Derive a 256-bit AES key from a backup passphrase and salt
   */
  static deriveKey(passphrase: string, salt: Buffer): Buffer {
    return crypto.pbkdf2Sync(passphrase, salt, PBKDF2_ITERATIONS, KEY_LENGTH, 'sha256');
  }

  /**
   * Encrypt arbitrary string or Buffer using AES-256-GCM
   */
  static encryptPayload(
    data: string | Buffer,
    passphrase?: string
  ): {
    ciphertext: Buffer;
    salt: Buffer;
    iv: Buffer;
    authTag: Buffer;
    packagedBuffer: Buffer;
  } {
    const inputBuffer = Buffer.isBuffer(data) ? data : Buffer.from(data, 'utf-8');
    const salt = crypto.randomBytes(SALT_LENGTH);
    const iv = crypto.randomBytes(IV_LENGTH);

    // If no passphrase provided, generate a random 256-bit encryption key
    const key = passphrase ? this.deriveKey(passphrase, salt) : crypto.randomBytes(KEY_LENGTH);

    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const encrypted = Buffer.concat([cipher.update(inputBuffer), cipher.final()]);
    const authTag = cipher.getAuthTag();

    // Binary packaging: [MAGIC(13)] [SALT(16)] [IV(12)] [AUTHTAG(16)] [CIPHERTEXT...]
    const packagedBuffer = Buffer.concat([MAGIC_HEADER, salt, iv, authTag, encrypted]);

    return {
      ciphertext: encrypted,
      salt,
      iv,
      authTag,
      packagedBuffer,
    };
  }

  /**
   * Decrypt packaged buffer or raw ciphertext using AES-256-GCM
   */
  static decryptPayload(
    encryptedPackage: Buffer,
    passphrase: string
  ): Buffer {
    // Check if packaged with magic header
    if (encryptedPackage.subarray(0, MAGIC_HEADER.length).equals(MAGIC_HEADER)) {
      let offset = MAGIC_HEADER.length;
      const salt = encryptedPackage.subarray(offset, offset + SALT_LENGTH);
      offset += SALT_LENGTH;
      const iv = encryptedPackage.subarray(offset, offset + IV_LENGTH);
      offset += IV_LENGTH;
      const authTag = encryptedPackage.subarray(offset, offset + TAG_LENGTH);
      offset += TAG_LENGTH;
      const ciphertext = encryptedPackage.subarray(offset);

      const key = this.deriveKey(passphrase, salt);
      const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
      decipher.setAuthTag(authTag);

      try {
        return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
      } catch (err) {
        throw new Error('Authentication failed: Invalid backup passphrase or corrupted archive.');
      }
    }

    throw new Error('Unrecognized backup package format. Missing NEXABACKUP_V1 header.');
  }

  /**
   * Calculate SHA-256 hash of a buffer or string
   */
  static sha256(data: Buffer | string): string {
    return crypto.createHash('sha256').update(data).digest('hex');
  }

  /**
   * Generate an emergency 24-word or hex backup recovery key
   */
  static generateRecoveryKey(): string {
    return crypto.randomBytes(32).toString('hex').match(/.{1,4}/g)?.join('-') || '';
  }
}
