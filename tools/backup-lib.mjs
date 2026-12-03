// Encrypt and decrypt backups. AES-256-GCM, key from a passphrase with scrypt.
// File layout: magic "DRB1" | salt 16 | iv 12 | tag 16 | ciphertext.
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto';

const MAGIC = Buffer.from('DRB1');
export const MIN_PASSPHRASE = 16;

function key(passphrase, salt) {
  if (typeof passphrase !== 'string' || passphrase.length < MIN_PASSPHRASE) {
    throw new Error(`Passphrase must be at least ${MIN_PASSPHRASE} characters`);
  }
  return scryptSync(passphrase, salt, 32);
}

export function encryptBackup(plain, passphrase) {
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key(passphrase, salt), iv);
  const body = Buffer.concat([c.update(plain), c.final()]);
  return Buffer.concat([MAGIC, salt, iv, c.getAuthTag(), body]);
}

export function decryptBackup(blob, passphrase) {
  if (blob.length < 48 || !blob.subarray(0, 4).equals(MAGIC)) {
    throw new Error('Not a DebateRizz backup file');
  }
  const salt = blob.subarray(4, 20);
  const iv = blob.subarray(20, 32);
  const tag = blob.subarray(32, 48);
  const d = createDecipheriv('aes-256-gcm', key(passphrase, salt), iv);
  d.setAuthTag(tag);
  try {
    return Buffer.concat([d.update(blob.subarray(48)), d.final()]);
  } catch {
    throw new Error('Wrong passphrase or damaged file');
  }
}

export function backupName(now = new Date()) {
  return `debaterizz-${now.toISOString().slice(0, 10)}.sql.enc`;
}
