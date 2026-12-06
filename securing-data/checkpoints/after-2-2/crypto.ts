// AES-256-GCM helpers for the encryption codec (lesson 2.2). Runs outside the Workflow sandbox only.
//
// Keys come from two environment variables (config.ts loads them from app/.keys.env):
//   PARCEL_PIGEON_KEYS    key-1:<base64 of 32 bytes>,key-2:<base64 of 32 bytes>,...
//   PARCEL_PIGEON_KEY_ID  the ID of the key that encrypts new data, for example key-1
// Old keys stay in the list so data they encrypted can still be decrypted (lesson 4.1).
// Error messages here name key IDs only, never key material.
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import './config';

export interface Key {
  id: string;
  bytes: Buffer;
}

const IV_LENGTH = 12; // bytes; the standard size for GCM
const TAG_LENGTH = 16; // bytes; GCM's authentication tag

// Read the key list each time, so tests can pass their own variables. `env` defaults to process.env.
function parseKeys(env: NodeJS.ProcessEnv): Map<string, Buffer> {
  const keys = new Map<string, Buffer>();
  for (const entry of (env.PARCEL_PIGEON_KEYS ?? '').split(',')) {
    const [id, base64] = entry.trim().split(':');
    if (!id || !base64) continue;
    const bytes = Buffer.from(base64, 'base64');
    if (bytes.length !== 32) {
      throw new Error(`Key "${id}" is not 32 bytes long; generate keys with npm run keygen`);
    }
    keys.set(id, bytes);
  }
  if (keys.size === 0) {
    throw new Error('No encryption keys: run npm run keygen');
  }
  return keys;
}

export function keyById(id: string, env: NodeJS.ProcessEnv = process.env): Key {
  const bytes = parseKeys(env).get(id);
  if (!bytes) {
    throw new Error(`No key with ID "${id}"`);
  }
  return { id, bytes };
}

export function currentKey(env: NodeJS.ProcessEnv = process.env): Key {
  parseKeys(env); // fails first if there are no keys at all
  const id = env.PARCEL_PIGEON_KEY_ID;
  if (!id) {
    throw new Error('PARCEL_PIGEON_KEY_ID is not set: run npm run keygen -- --list');
  }
  return keyById(id, env);
}

// Returns iv | ciphertext | tag. A fresh random IV every time: never reuse an IV with the same key.
export function encryptBytes(key: Key, plaintext: Uint8Array): Buffer {
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv('aes-256-gcm', key.bytes, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  return Buffer.concat([iv, ciphertext, cipher.getAuthTag()]);
}

// Throws if the data was changed or encrypted with a different key (the tag doesn't match).
export function decryptBytes(key: Key, data: Uint8Array): Buffer {
  const buffer = Buffer.from(data);
  const iv = buffer.subarray(0, IV_LENGTH);
  const tag = buffer.subarray(buffer.length - TAG_LENGTH);
  const ciphertext = buffer.subarray(IV_LENGTH, buffer.length - TAG_LENGTH);
  const decipher = createDecipheriv('aes-256-gcm', key.bytes, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}
