// Tests for the encryption codec (lesson 2.2). They use a throwaway key made here, never your real
// keys, and need no dev server.
import { METADATA_ENCODING_KEY, Payload } from '@temporalio/common';
import assert from 'node:assert';
import { randomBytes } from 'node:crypto';
import { EncryptionCodec } from './encryption-codec';
import { payloadConverter } from './payload-converter';

const testEnv = {
  PARCEL_PIGEON_KEYS: `test-key:${randomBytes(32).toString('base64')}`,
  PARCEL_PIGEON_KEY_ID: 'test-key',
};
const codec = new EncryptionCodec(testEnv);
const plain = payloadConverter.toPayload({ customer: 'Ada', instructions: 'gate code 4417' });
const text = (bytes?: Uint8Array | null) => Buffer.from(bytes ?? []).toString('utf8');

describe('EncryptionCodec', () => {
  it('decodes what it encoded', async () => {
    const [encrypted] = await codec.encode([plain]);
    const [decrypted] = await codec.decode([encrypted]);
    assert.deepStrictEqual(payloadConverter.fromPayload(decrypted), { customer: 'Ada', instructions: 'gate code 4417' });
  });

  it('hides the contents and labels the key', async () => {
    const [encrypted] = await codec.encode([plain]);
    assert.strictEqual(text(encrypted.metadata?.[METADATA_ENCODING_KEY]), 'binary/encrypted');
    assert.strictEqual(text(encrypted.metadata?.['encryption-key-id']), 'test-key');
    assert.ok(!text(encrypted.data).includes('4417'));
  });

  it('gives different ciphertext each time for the same value', async () => {
    const [first] = await codec.encode([plain]);
    const [second] = await codec.encode([plain]);
    assert.notDeepStrictEqual(Buffer.from(first.data!), Buffer.from(second.data!));
  });

  it('refuses ciphertext that was changed', async () => {
    const [encrypted] = await codec.encode([plain]);
    const tampered: Payload = { ...encrypted, data: Buffer.from(encrypted.data!) };
    tampered.data![20] ^= 1; // flip one bit
    await assert.rejects(codec.decode([tampered]));
  });

  it('passes unencrypted payloads through unchanged', async () => {
    const [decoded] = await codec.decode([plain]);
    assert.deepStrictEqual(decoded, plain);
  });
});
