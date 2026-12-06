/**
 * SecureVault Zero-Knowledge Cryptographic Engine
 *
 * Built using the standard Web Cryptography API (subtle crypto)
 * Operates in modern browsers and Node.js v19+ environments.
 */

// Helper functions for Base64 encoding/decoding of binary buffers
export function bufferToBase64(buffer: ArrayBuffer | Uint8Array): string {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function base64ToBuffer(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Generate cryptographically secure random bytes
 */
export function generateRandomBytes(length: number): Uint8Array {
  const array = new Uint8Array(length);
  globalThis.crypto.getRandomValues(array);
  return array;
}

/**
 * Derive a 256-bit AES-GCM Master Key from master password and unique salt using PBKDF2
 */
export async function deriveMasterKey(password: string, salt: Uint8Array): Promise<CryptoKey> {
  const encoder = new TextEncoder();
  const passwordKey = await globalThis.crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveKey']
  );

  return await globalThis.crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as any,
      iterations: 100000,
      hash: 'SHA-256',
    },
    passwordKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt', 'wrapKey', 'unwrapKey']
  );
}

/**
 * Generate a new random 256-bit AES-GCM Vault Key
 */
export async function generateVaultKey(): Promise<CryptoKey> {
  return await globalThis.crypto.subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    true, // extractable so it can be wrapped
    ['encrypt', 'decrypt']
  );
}

/**
 * Wrap (encrypt) the Vault Key using the Derived Master Key
 */
export async function wrapVaultKey(
  vaultKey: CryptoKey,
  masterKey: CryptoKey
): Promise<{ wrappedKey: string; iv: string }> {
  const iv = generateRandomBytes(12);
  const rawVaultKey = await globalThis.crypto.subtle.exportKey('raw', vaultKey);

  const encrypted = await globalThis.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as any },
    masterKey,
    rawVaultKey
  );

  return {
    wrappedKey: bufferToBase64(encrypted),
    iv: bufferToBase64(iv),
  };
}

/**
 * Unwrap (decrypt) the Vault Key using the Derived Master Key
 */
export async function unwrapVaultKey(
  wrappedKeyBase64: string,
  ivBase64: string,
  masterKey: CryptoKey
): Promise<CryptoKey> {
  const wrappedBytes = base64ToBuffer(wrappedKeyBase64);
  const iv = base64ToBuffer(ivBase64);

  const decryptedRawKey = await globalThis.crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: iv as any },
    masterKey,
    wrappedBytes as any
  );

  return await globalThis.crypto.subtle.importKey(
    'raw',
    decryptedRawKey,
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt']
  );
}

/**
 * Encrypt arbitrary JSON payload using the Vault Key (AES-256-GCM)
 */
export async function encryptVaultPayload(
  payload: any,
  vaultKey: CryptoKey
): Promise<{ encryptedData: string; iv: string }> {
  const iv = generateRandomBytes(12);
  const jsonString = JSON.stringify(payload);
  const encoded = new TextEncoder().encode(jsonString);

  const encrypted = await globalThis.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as any },
    vaultKey,
    encoded as any
  );

  return {
    encryptedData: bufferToBase64(encrypted),
    iv: bufferToBase64(iv),
  };
}

/**
 * Decrypt ciphertext payload using the Vault Key (AES-256-GCM)
 */
export async function decryptVaultPayload<T = any>(
  encryptedDataBase64: string,
  ivBase64: string,
  vaultKey: CryptoKey
): Promise<T> {
  const ciphertext = base64ToBuffer(encryptedDataBase64);
  const iv = base64ToBuffer(ivBase64);

  const decrypted = await globalThis.crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: iv as any },
    vaultKey,
    ciphertext as any
  );

  const decoded = new TextDecoder().decode(decrypted);
  return JSON.parse(decoded) as T;
}

/**
 * Configurable Password Generator with Entropy Calculation
 */
export interface PasswordGeneratorOptions {
  length?: number;
  includeUppercase?: boolean;
  includeLowercase?: boolean;
  includeNumbers?: boolean;
  includeSymbols?: boolean;
  excludeAmbiguous?: boolean;
}

export function generateSecurePassword(options: PasswordGeneratorOptions = {}): {
  password: string;
  entropy: number;
  strength: 'weak' | 'fair' | 'good' | 'strong';
} {
  const {
    length = 20,
    includeUppercase = true,
    includeLowercase = true,
    includeNumbers = true,
    includeSymbols = true,
    excludeAmbiguous = false,
  } = options;

  let upperChars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  let lowerChars = 'abcdefghijklmnopqrstuvwxyz';
  let numberChars = '0123456789';
  let symbolChars = '!@#$%^&*()_+-=[]{}|;:,.<>?';

  if (excludeAmbiguous) {
    upperChars = upperChars.replace(/[IO]/g, '');
    lowerChars = lowerChars.replace(/[lo]/g, '');
    numberChars = numberChars.replace(/[01]/g, '');
    symbolChars = symbolChars.replace(/[|:;]/g, '');
  }

  let charset = '';
  const requiredChars: string[] = [];

  if (includeUppercase) {
    charset += upperChars;
    requiredChars.push(upperChars[Math.floor(Math.random() * upperChars.length)]);
  }
  if (includeLowercase) {
    charset += lowerChars;
    requiredChars.push(lowerChars[Math.floor(Math.random() * lowerChars.length)]);
  }
  if (includeNumbers) {
    charset += numberChars;
    requiredChars.push(numberChars[Math.floor(Math.random() * numberChars.length)]);
  }
  if (includeSymbols) {
    charset += symbolChars;
    requiredChars.push(symbolChars[Math.floor(Math.random() * symbolChars.length)]);
  }

  if (!charset) {
    charset = lowerChars + numberChars;
  }

  const randomBytes = generateRandomBytes(length);
  const result: string[] = [...requiredChars];

  for (let i = requiredChars.length; i < length; i++) {
    const randomIndex = randomBytes[i] % charset.length;
    result.push(charset[randomIndex]);
  }

  // Shuffle array using Fisher-Yates with crypto random bytes
  const shuffleBytes = generateRandomBytes(result.length);
  for (let i = result.length - 1; i > 0; i--) {
    const j = shuffleBytes[i] % (i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }

  const password = result.join('');
  const entropy = Math.round(length * (Math.log(charset.length) / Math.log(2)));

  let strength: 'weak' | 'fair' | 'good' | 'strong' = 'weak';
  if (entropy >= 80) strength = 'strong';
  else if (entropy >= 60) strength = 'good';
  else if (entropy >= 40) strength = 'fair';

  return { password, entropy, strength };
}

/**
 * Base32 Decoder for RFC 6238 TOTP Secrets
 */
export function base32ToUint8Array(base32: string): Uint8Array {
  const clean = base32.toUpperCase().replace(/[\s=-]/g, '');
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = 0;
  let value = 0;
  const output: number[] = [];

  for (let i = 0; i < clean.length; i++) {
    const idx = alphabet.indexOf(clean[i]);
    if (idx === -1) continue;

    value = (value << 5) | idx;
    bits += 5;

    if (bits >= 8) {
      output.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }

  return new Uint8Array(output);
}

/**
 * Generate RFC 6238 Time-based One-Time Password (TOTP)
 */
export async function generateTOTP(
  secretBase32: string,
  timeStepSeconds: number = 30,
  digits: number = 6
): Promise<{ code: string; remainingSeconds: number }> {
  const keyBytes = base32ToUint8Array(secretBase32);
  const now = Math.floor(Date.now() / 1000);
  const counter = Math.floor(now / timeStepSeconds);
  const remainingSeconds = timeStepSeconds - (now % timeStepSeconds);

  // Counter must be 8-byte big-endian buffer
  const counterBuffer = new ArrayBuffer(8);
  const dataView = new DataView(counterBuffer);
  dataView.setUint32(4, counter, false); // low 32 bits

  const cryptoKey = await globalThis.crypto.subtle.importKey(
    'raw',
    keyBytes as any,
    { name: 'HMAC', hash: 'SHA-1' },
    false,
    ['sign']
  );

  const hmac = await globalThis.crypto.subtle.sign('HMAC', cryptoKey, counterBuffer);
  const hmacBytes = new Uint8Array(hmac);

  // Dynamic truncation (RFC 4226)
  const offset = hmacBytes[hmacBytes.length - 1] & 0x0f;
  const binaryCode =
    ((hmacBytes[offset] & 0x7f) << 24) |
    ((hmacBytes[offset + 1] & 0xff) << 16) |
    ((hmacBytes[offset + 2] & 0xff) << 8) |
    (hmacBytes[offset + 3] & 0xff);

  const otp = binaryCode % Math.pow(10, digits);
  const code = String(otp).padStart(digits, '0');

  return { code, remainingSeconds };
}

/**
 * Generate a 128-bit Recovery Key for emergency vault recovery
 */
export function generateRecoveryKey(): string {
  const bytes = generateRandomBytes(16);
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
  return `${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 24)}-${hex.slice(24, 28)}-${hex.slice(28, 32)}`;
}
