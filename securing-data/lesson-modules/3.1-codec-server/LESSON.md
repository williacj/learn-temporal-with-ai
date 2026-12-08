# Lesson 3.1: A Codec Server

**Covers (Securing Application Data):** Sharing converter logic, remote data decoding, working with
decoded payloads (hands-on exercise 2, server part)
**Time:** about 10 minutes
**Starts from:** `checkpoints/after-2-3/`; dev server, courier service, and Worker running;
booking 2202 completed (lesson 2.2). **Ends at:** `checkpoints/after-3-1/`, plus
`app/histories/delivery-order-2202.json`.

## Learning goals

By the end the learner can:
- Explain what a Codec Server is, who calls it, and why it's dangerous.
- Build one with the app's own codecs and use it from the CLI.
- Tell which tools decode by themselves and which need the Codec Server.

---

## Step 0: State check (instructor)

Compare `app/src/` with `checkpoints/after-2-3/`. `temporal workflow list` should show
`delivery-order-2202` Completed. If it's missing (dev server restarted), book a new one with
`npm run client -- Ada harbor 2203 "gate code 4417, ring twice"` and use that ID wherever this
lesson says 2202. The Codec Server's port, 4546, must be free (`npm run check` says so).

## Step 1: Support's problem

SAY: Support's complaint: since the encryption change, a booking in `temporal workflow show` is
ciphertext, so they can't help a customer on the phone.

ASK: "What would a tool like the CLI need in order to show plaintext again? And why might the
security team get nervous about whatever you build?"

STOP

SAY: It needs the codecs, and the codecs need the keys. Giving the CLI (or the Web UI) the keys
would spread them everywhere. Instead, you run a small HTTP service, a **Codec Server**, that has
your codecs and keys; the CLI sends it encoded payloads and gets decoded ones back. The Temporal
Service is never involved, and never sees the keys or the plaintext. But anyone who can reach the
Codec Server can decrypt anything: that's the nervous part, and lesson 3.2 deals with it.

## Step 2: Build it

SAY: The protocol is simple: `POST /decode` (and `/encode`) with JSON
`{"payloads": [{"metadata": {...}, "data": "..."}]}`, every value base64-encoded, and the answer
in the same shape. The file imports the app's own `data-converter.ts`, so it uses exactly the codecs
the Worker uses: the converter logic is shared, not copied.

DO: create `src/codec-server.ts`. The part marked "Given" is plumbing (base64 conversion and HTTP
helpers); in **You drive** mode, give them that part as is and let them write `encode`, `decode`,
and the request handler from the comments before showing the rest.

```typescript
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
```

SAY: Two things to notice: the log line records the route, the Namespace and a count, never payload
contents; and the optional first path segment lets the same server answer `/default/decode`, which
matters in Step 4. (`package.json` already has the `codec-server` script pointing at this file.)

DO (learner): `npm run typecheck`, then in a fourth terminal, in `app/`: `npm run codec-server`.
It prints `Codec Server listening on http://localhost:4546 (codecs: CompressionCodec,
EncryptionCodec)`.

STOP

## Step 3: Read a booking again

ASK: "Booking 2202 was encrypted before compression existed. The server decodes with *both* codecs.
Will it manage?"

Ask only that; don't explain the decode order in the question. Let them reason it out.

STOP

DO (learner):

```bash
temporal workflow show --workflow-id delivery-order-2202 --codec-endpoint http://localhost:4546
```

The `Result` line is readable JSON again (`Ada, your parcel to harbor costs $8.00 ...`) and
`ResultEncoding` says `json/plain`. Add `--detailed` and they find `input[0].customer: Ada` and
`input[0].instructions: gate code 4417, ring twice`.

SAY: Yes. Decoding runs in reverse list order, so the encryption codec goes first and decrypts it
back to `json/plain`. The compression codec then sees no `binary/zlib` label and passes it
through. In the Codec Server's terminal: one line per payload,
`POST /decode namespace=default payloads=1 -> 200`, eight for one `show`. The CLI fetched
ciphertext from the Service and asked *their* server to decode it.

SAY: `--codec-endpoint` is a global CLI option, which is why `temporal workflow show --help`
doesn't mention it; `temporal options` lists it along with `--codec-auth` and `--codec-header`.
Setting `TEMPORAL_CODEC_ENDPOINT=http://localhost:4546` in the environment does the same for every
command.

## Step 4: The Namespace in the URL

SAY: Temporal's docs often write a Codec Server endpoint as `http://host/{namespace}`; the CLI
replaces `{namespace}` with the real Namespace before calling.

DO (learner):

```bash
temporal workflow show --workflow-id delivery-order-2202 --codec-endpoint 'http://localhost:4546/{namespace}'
```

Same readable output; the server's log now shows `POST /default/decode namespace=default`. A server
shared by several Namespaces can use that to pick keys or check access. (If they wrote the handler
themselves and their log doesn't print the URL, point to `req.url` in the reference log line, or
skip the comparison; the readable output is what matters.)

## Step 5: When the server is down

ASK: "Stop the Codec Server (Ctrl+C) and run the Step 3 command again. What do you predict?"

STOP

EXPECT: the command hangs for about 10 seconds, then prints `Error: displaying history failed:
context deadline exceeded`. That's the CLI giving up on the Codec Server, not a problem with the
Temporal Service.

DO (learner): run it; then start the Codec Server again with `npm run codec-server`.

## Step 6: Try it by hand

DO (learner): an encode, piped straight into a decode. The input is the payload for
`{"customer":"Ada"}` (its `encoding` is `json/plain` and its data the JSON, both in base64):

```bash
curl -s -X POST http://localhost:4546/encode -H 'Content-Type: application/json' \
  -d '{"payloads":[{"metadata":{"encoding":"anNvbi9wbGFpbg=="},"data":"eyJjdXN0b21lciI6IkFkYSJ9"}]}' \
  | curl -s -X POST http://localhost:4546/decode -H 'Content-Type: application/json' -d @-
```

They get back exactly the payload they sent. (Running only the first `curl` shows the encrypted
form: an `encoding` of `YmluYXJ5L2VuY3J5cHRlZA==` and an `encryption-key-id` of `a2V5LTE=`.)

ASK: "That took no password and no Temporal access at all. What does that tell you about who
should be able to reach this server?"

STOP

(Only people allowed to read every customer's data. Lesson 3.2 adds the lock.)

## Step 7: Replaying an encrypted history

SAY: Replay tests (from 102 lesson 4.2) feed a saved history to today's Workflow code. A saved
history now holds ciphertext.

DO (learner), in `app/`:

```bash
mkdir -p histories
temporal workflow show --workflow-id delivery-order-2202 --output json > histories/delivery-order-2202.json
```

(If they exported `TEMPORAL_CODEC_ENDPOINT` in this terminal, have them `unset` it first: `--output
json` honors the endpoint, and in testing it then saved decoded `json/plain` payloads.)

ASK: "No `--codec-endpoint` this time, so the file holds ciphertext. Will `npm test`'s replay test
be able to use it?"

STOP

DO (learner): `npm test`. 19 passing: the replay test now runs (it was skipped before) and passes.

SAY: The replay test uses the app's own data converter, with the codecs, so it decodes on its own.
In testing, the same history replayed *without* a data converter failed with
`Unknown encoding: binary/encrypted`. So: SDK code (client, Worker, status tool, tests) decodes
with `data-converter.ts` and the keys; only tools without your code (the CLI and the Web UI) need
the Codec Server. This saved history is REQUIRED: lesson 4.1 uses it. (`histories/` isn't
committed to git.)

## Wrap-up

Compare `app/src/` with `checkpoints/after-3-1/`. Leave the Codec Server running.

Update `PROGRESS.md` (check off 3.1 with today's date).

SAY (under 80 words): a Codec Server decodes for tools that don't have your code, using the same
codecs and keys, and the Temporal Service never sees the result; it's also a skeleton key. Next,
lesson 3.2: the Web UI, CORS, and locking the server down. Say "start lesson 3.2".

STOP
