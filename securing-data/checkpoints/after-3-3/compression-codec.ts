// A payload codec that compresses every payload with deflate (lesson 2.3).
// Like the encryption codec, it runs only outside the Workflow sandbox.
import { METADATA_ENCODING_KEY, Payload, PayloadCodec } from '@temporalio/common';
import { temporal } from '@temporalio/proto';
import { deflateSync, inflateSync } from 'node:zlib';

const ENCODING = 'binary/zlib';
const encoder = new TextEncoder();
const decoder = new TextDecoder();

export class CompressionCodec implements PayloadCodec {
  async encode(payloads: Payload[]): Promise<Payload[]> {
    return payloads.map((payload) => ({
      metadata: { [METADATA_ENCODING_KEY]: encoder.encode(ENCODING) },
      data: deflateSync(temporal.api.common.v1.Payload.encode(payload).finish()),
    }));
  }

  async decode(payloads: Payload[]): Promise<Payload[]> {
    return payloads.map((payload) => {
      if (decoder.decode(payload.metadata?.[METADATA_ENCODING_KEY]) !== ENCODING) {
        return payload; // not compressed: pass it on
      }
      return temporal.api.common.v1.Payload.decode(inflateSync(payload.data ?? new Uint8Array()));
    });
  }
}
