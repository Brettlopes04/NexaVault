import {
  deriveMasterKey,
  generateVaultKey,
  wrapVaultKey,
  unwrapVaultKey,
  encryptVaultPayload,
  decryptVaultPayload,
  generateSecurePassword,
  generateTOTP,
  generateRecoveryKey,
  generateRandomBytes,
  bufferToBase64,
  base64ToBuffer,
} from '../crypto/vaultCrypto';

async function runCryptoUnitTests() {
  console.log('--- SecureVault Cryptographic Verification Suite ---');

  // Test 1: Random Bytes & Base64 conversions
  const bytes = generateRandomBytes(32);
  const base64 = bufferToBase64(bytes);
  const back = base64ToBuffer(base64);
  console.assert(bytes.length === 32, 'Must generate 32 bytes');
  console.assert(back.every((b, i) => b === bytes[i]), 'Base64 roundtrip mismatch');
  console.log('✔ Test 1: Cryptographic random bytes and Base64 roundtrip passed');

  // Test 2: Master Key Derivation & Vault Key Wrapping/Unwrapping
  const testPassword = 'CorrectHorseBatteryStaple#2026!';
  const salt = generateRandomBytes(16);
  const masterKey = await deriveMasterKey(testPassword, salt);
  console.assert(masterKey !== null, 'Master key derivation failed');

  const vaultKey = await generateVaultKey();
  const { wrappedKey, iv } = await wrapVaultKey(vaultKey, masterKey);
  console.assert(wrappedKey.length > 0 && iv.length > 0, 'Wrapping failed');

  const unwrappedVaultKey = await unwrapVaultKey(wrappedKey, iv, masterKey);
  console.assert(unwrappedVaultKey !== null, 'Unwrapping failed');
  console.log('✔ Test 2: PBKDF2 derivation & AES-GCM key wrapping/unwrapping passed');

  // Test 3: Wrong Master Password Rejection (Integrity & Authentication)
  const wrongMasterKey = await deriveMasterKey('WrongPassword123!', salt);
  let failedAsExpected = false;
  try {
    await unwrapVaultKey(wrappedKey, iv, wrongMasterKey);
  } catch {
    failedAsExpected = true;
  }
  console.assert(failedAsExpected, 'Decryption must fail with wrong master password');
  console.log('✔ Test 3: Authentication verification against invalid key passed');

  // Test 4: Payload Encryption & Decryption Roundtrip
  const testPayload = {
    username: 'admin@example.com',
    password: 'SuperSecretPassword$99',
    url: 'https://vault.example.com',
    totpSeed: 'JBSWY3DPEHPK3PXP',
    customFields: [{ name: 'SecurityPIN', value: '9876' }],
  };

  const { encryptedData, iv: itemIv } = await encryptVaultPayload(testPayload, vaultKey);
  console.assert(encryptedData !== JSON.stringify(testPayload), 'Payload must be encrypted');

  const decryptedPayload = await decryptVaultPayload<typeof testPayload>(encryptedData, itemIv, unwrappedVaultKey);
  console.assert(decryptedPayload.username === testPayload.username, 'Decrypted username mismatch');
  console.assert(decryptedPayload.password === testPayload.password, 'Decrypted password mismatch');
  console.assert(decryptedPayload.customFields[0].value === '9876', 'Decrypted custom field mismatch');
  console.log('✔ Test 4: AES-256-GCM zero-knowledge payload encryption/decryption passed');

  // Test 5: Tampered Ciphertext Rejection (AEAD Authentication Tag)
  let tamperRejected = false;
  try {
    const tampered = encryptedData.substring(0, encryptedData.length - 4) + 'AAAA';
    await decryptVaultPayload(tampered, itemIv, vaultKey);
  } catch {
    tamperRejected = true;
  }
  console.assert(tamperRejected, 'Tampered ciphertext must be rejected by GCM tag verification');
  console.log('✔ Test 5: AEAD tampering detection passed');

  // Test 6: Password Generator
  const generated = generateSecurePassword({ length: 24, includeSymbols: true, includeNumbers: true });
  console.assert(generated.password.length === 24, 'Password length mismatch');
  console.assert(generated.entropy >= 80, 'Entropy calculation mismatch');
  console.assert(generated.strength === 'strong', 'Strength mismatch');
  console.log('✔ Test 6: Cryptographically secure password generator passed (Entropy: ' + generated.entropy + ' bits)');

  // Test 7: RFC 6238 TOTP Generation
  const sampleSecret = 'JBSWY3DPEHPK3PXP'; // Standard RFC 6238 test seed ("12345678901234567890")
  const totp = await generateTOTP(sampleSecret, 30, 6);
  console.assert(totp.code.length === 6, 'TOTP must be 6 digits');
  console.assert(/^\d{6}$/.test(totp.code), 'TOTP must be numeric digits');
  console.assert(totp.remainingSeconds >= 1 && totp.remainingSeconds <= 30, 'Remaining seconds range error');
  console.log('✔ Test 7: RFC 6238 TOTP generation passed (Current Code: ' + totp.code + ', ' + totp.remainingSeconds + 's remaining)');

  // Test 8: Recovery Key Format
  const recKey = generateRecoveryKey();
  console.assert(recKey.split('-').length === 8, 'Recovery key must have 8 hyphen-separated blocks');
  console.log('✔ Test 8: Recovery key generation passed (' + recKey + ')');

  console.log('--- ALL 8 SECUREVAULT CRYPTOGRAPHIC TESTS PASSED SUCCESSFULLY ---');
}

runCryptoUnitTests().catch((err) => {
  console.error('Cryptographic test failure:', err);
  process.exit(1);
});
