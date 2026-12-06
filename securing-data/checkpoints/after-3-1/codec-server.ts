// Parcel Pigeon's Codec Server (lesson 3.1): decodes and encodes payloads for tools that don't have
// your code, such as the Temporal CLI and Web UI. It uses the app's own codecs, so it can read
// anything your Worker writes. Anyone who can reach it can decrypt your data: keep it private.
//
//   npm run codec-server        listens on http://localhost:4546 (set CODEC_PORT to change it)
//
// Routes: POST /decode and POST /encode, also as /<namespace>/decode and /<namespace>/encode.
import type { Payload } from '@temporalio/common';
import http from 'node:http';
import { dataConverter } from './data-converter';

const PORT = Number(process.env.CODEC_PORT ?? 4546);
const codecs = dataConverter.payloadCodecs ?? [];

// --- Given: the JSON format the CLI and Web UI send (base64 strings) <-> Payload objects. ---
interface JsonPayload {
  metadata?: Record<string, string>;
  data?: string;
}

function fromJson({ metadata = {}, data = '' }: JsonPayload): Payload {
  return {
    metadata: Object.fromEntries(Object.entries(metadata).map(([k, v]) => [k, Buffer.from(v, 'base64')])),
    data: Buffer.from(data, 'base64'),
  };
}

function toJson({ metadata, data }: Payload): JsonPayload {
  return {
    metadata: Object.fromEntries(
      Object.entries(metadata ?? {}).map(([k, v]) => [k, Buffer.from(v ?? []).toString('base64')]),
    ),
    data: Buffer.from(data ?? []).toString('base64'),
  };
}

async function readBody(req: http.IncomingMessage): Promise<string> {
  let body = '';
  for await (const chunk of req) body += chunk;
  return body;
}

function send(res: http.ServerResponse, status: number, body?: unknown) {
  res.writeHead(status, body === undefined ? {} : { 'Content-Type': 'application/json' });
  res.end(body === undefined ? undefined : JSON.stringify(body));
}
// --- End of the given part. ---

// Encode runs the codecs in array order; decode runs them in reverse, as the Worker does.
async function encode(payloads: Payload[]): Promise<Payload[]> {
  for (const codec of codecs) payloads = await codec.encode(payloads);
  return payloads;
}

async function decode(payloads: Payload[]): Promise<Payload[]> {
  for (const codec of [...codecs].reverse()) payloads = await codec.decode(payloads);
  return payloads;
}

const server = http.createServer(async (req, res) => {
  // /decode, /encode, or the same after one path segment naming the Namespace: /default/decode
  const match = /^(?:\/([^/]+))?\/(decode|encode)$/.exec(new URL(req.url ?? '/', 'http://localhost').pathname);
  if (req.method !== 'POST' || !match) {
    return send(res, 404, { error: 'Try POST /decode or POST /encode' });
  }
  const [, pathNamespace, action] = match;
  const namespace = pathNamespace ?? req.headers['x-namespace'] ?? '-';
  try {
    const { payloads } = JSON.parse(await readBody(req)) as { payloads: JsonPayload[] };
    const input = payloads.map(fromJson);
    const output = action === 'decode' ? await decode(input) : await encode(input);
    // Log what happened, never the payloads themselves.
    console.log(`${new Date().toISOString().slice(11, 19)} POST ${req.url} namespace=${namespace} payloads=${payloads.length} -> 200`);
    send(res, 200, { payloads: output.map(toJson) });
  } catch (err) {
    console.log(`${new Date().toISOString().slice(11, 19)} POST ${req.url} namespace=${namespace} -> 400 (${(err as Error).message})`);
    send(res, 400, { error: (err as Error).message });
  }
});

server.listen(PORT, () => {
  console.log(`Codec Server listening on http://localhost:${PORT} (codecs: ${codecs.map((c) => c.constructor.name).join(', ')})`);
});
