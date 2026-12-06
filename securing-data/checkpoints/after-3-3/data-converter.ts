// The app's data converter: how every value that crosses into Temporal (Workflow input and result,
// Activity input and result, memos, ...) becomes a payload, and back. Every process that reads or
// writes those payloads must use the same one, so the client, the Worker, the status tool, the
// tests, and the production bundle all import it from here.
import type { DataConverter } from '@temporalio/common';
import { CompressionCodec } from './compression-codec';
import { EncryptionCodec } from './encryption-codec';

export const dataConverter: DataConverter = {
  // A path, not an object: the Worker bundles this file into the Workflow sandbox (lesson 2.1).
  payloadConverterPath: require.resolve('./payload-converter'),
  // Error messages and stack traces go through the codecs too (lesson 3.3).
  failureConverterPath: require.resolve('./failure-converter'),
  // Objects, not paths: codecs run outside the sandbox (lesson 2.2).
  // Encoding runs in array order (compress, then encrypt); decoding runs in reverse (lesson 2.3).
  payloadCodecs: [new CompressionCodec(), new EncryptionCodec()],
};
