// Tests for the compression codec (lesson 2.3). No dev server needed.
import { METADATA_ENCODING_KEY } from '@temporalio/common';
import assert from 'node:assert';
import { CompressionCodec } from './compression-codec';
import { payloadConverter } from './payload-converter';

const codec = new CompressionCodec();
const manifest = Array.from({ length: 500 }, (_, i) => `${i} | Lantern & Vale | Signed lease agreement | sealed envelope`).join('\n');
const plain = payloadConverter.toPayload({ customer: 'Ada', manifest });

describe('CompressionCodec', () => {
  it('decodes what it encoded', async () => {
    const [compressed] = await codec.encode([plain]);
    const [decompressed] = await codec.decode([compressed]);
    assert.deepStrictEqual(payloadConverter.fromPayload(decompressed), { customer: 'Ada', manifest });
  });

  it('makes a repetitive manifest much smaller', async () => {
    const [compressed] = await codec.encode([plain]);
    assert.strictEqual(Buffer.from(compressed.metadata![METADATA_ENCODING_KEY]).toString(), 'binary/zlib');
    assert.ok(compressed.data!.length < plain.data!.length / 5);
  });

  it('passes uncompressed payloads through unchanged', async () => {
    const [decoded] = await codec.decode([plain]);
    assert.deepStrictEqual(decoded, plain);
  });
});
