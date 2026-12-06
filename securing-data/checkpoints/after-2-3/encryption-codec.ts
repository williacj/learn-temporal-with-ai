// A payload codec that encrypts every payload with AES-256-GCM (lesson 2.2).
// Codecs run only outside the Workflow sandbox (client, Worker, Codec Server), so Node APIs are fine.
import { METADATA_ENCODING_KEY, Payload, PayloadCodec } from '@temporalio/common';
import { temporal } from '@temporalio/proto';
import { currentKey, decryptBytes, encryptBytes, keyById } from './crypto';

const ENCODING = 'binary/encrypted';
const KEY_ID = 'encryption-key-id';
const encoder = new TextEncoder();
const decoder = new TextDecoder();

export class EncryptionCodec implements PayloadCodec {
  // Tests pass their own variables; the app uses process.env (loaded from .keys.env by config.ts).
  constructor(private readonly env: NodeJS.ProcessEnv = process.env) {}

  async encode(payloads: Payload[]): Promise<Payload[]> {
    const key = currentKey(this.env);
    return payloads.map((payload) => ({
      metadata: {
        [METADATA_ENCODING_KEY]: encoder.encode(ENCODING),
        [KEY_ID]: encoder.encode(key.id), // which key to decrypt with, readable by design (lesson 4.1)
      },
      // Encrypt the whole payload, metadata included, so even its original encoding is hidden.
      data: encryptBytes(key, temporal.api.common.v1.Payload.encode(payload).finish()),
    }));
  }

  async decode(payloads: Payload[]): Promise<Payload[]> {
    return payloads.map((payload) => {
      if (decoder.decode(payload.metadata?.[METADATA_ENCODING_KEY]) !== ENCODING) {
        return payload; // not encrypted (for example, written before this codec existed): pass it on
      }
      const key = keyById(decoder.decode(payload.metadata?.[KEY_ID]), this.env);
      return temporal.api.common.v1.Payload.decode(decryptBytes(key, payload.data ?? new Uint8Array()));
    });
  }
}
