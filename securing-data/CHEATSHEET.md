# Cheat Sheet

The vocabulary and commands from Securing Application Data on one page. Read it any time, or ask
your AI tutor to explain any line. The Temporal basics this course builds on are summarized at the
end.

## Words

| Term | Meaning |
|---|---|
| **Payload** | A value as Temporal stores it: bytes (`data`) plus `metadata`, chiefly an `encoding` that says how to read the bytes (`json/plain`, `binary/plain`, `binary/null`, or your own such as `binary/encrypted`). |
| **data converter** | The SDK component that turns every value crossing into Temporal (Workflow and Activity inputs and results, Signal, Query and Update arguments, memos) into payloads and back. Configured once, in `data-converter.ts`, and used by every process: client, Worker, status tool, tests, bundle. |
| **payload converter** | The data converter's first stage: value to payload and back. The default is a chain: `undefined` to `binary/null`, `Uint8Array` to `binary/plain`, everything else to JSON (`json/plain`). It also runs inside the Workflow sandbox, so it's configured by file path and can't use Node APIs. |
| **Composite payload converter** | A payload converter made of a list of converters, tried in order; the first that accepts a value encodes it, and the payload's `encoding` picks the one that decodes it. |
| **payload codec** | An optional second stage: payload to payload, such as encryption or compression. Codecs run in order on the way out and in reverse on the way in, only outside the Workflow sandbox (client, Worker, Codec Server), so they may use Node APIs, keys, and the network. |
| **failure converter** | Turns errors into the failures stored in a history, and back. With `encodeCommonAttributes: true`, the message and stack trace move into an encoded payload (shown as `Encoded failure`), so the codecs process them. The failure *type* stays plain. |
| **AES-256-GCM** | The symmetric encryption used here: one 32-byte key encrypts and decrypts. Each encryption needs a fresh random IV, and adds an authentication tag, so changed ciphertext fails to decrypt. |
| **IV** | Initialization vector: 12 random bytes per encryption, stored next to the ciphertext. Not secret, but must never repeat with the same key. |
| **Key ID** | The name of the key that encrypted a payload (`key-1`), stored in plain metadata (`encryption-key-id`) so a reader knows which key to decrypt with. It's what makes key rotation possible. |
| **Key rotation** | Replacing the key that encrypts new data while keeping old keys for reading old data. Safe order: add the new key to every reader, switch the current key, retire the old key only when nothing stored needs it. |
| **Codec Server** | An HTTP service you run that applies your codecs for tools that don't have your code (the CLI and Web UI): `POST /decode` and `POST /encode`, JSON with base64 fields. The Temporal Service never calls it and never sees its keys or results. Anyone who can reach it can decrypt, so it needs authentication beyond localhost. |
| **CORS** | Browser rules for cross-origin requests. The Web UI's JavaScript calls the Codec Server directly from the browser, so the server must allow the UI's origin. CORS limits web pages, not people: it's not access control. |
| **Search Attribute** | An indexed field on a Workflow Execution for `temporal workflow list --query`. Never encoded, because the Service must read it to index it: keep personal data out of it. |
| **Payload size limit** | The Temporal Service refuses payloads over a limit (2 MB by default, per Temporal's docs), and gRPC requests over 4 MB. A refused start creates nothing. Big data belongs outside the history, with a reference passed instead (the claim check pattern). |

## Commands

```bash
# The processes (each in its own terminal; app/ for the npm ones)
temporal server start-dev                     # local Temporal Service; Web UI at http://localhost:8233
npm run courier                               # courier pricing service on port 4545
npm run worker                                # the Worker
npm run codec-server                          # the Codec Server on port 4546 (lesson 3.1)
CODEC_TOKEN=<token> npm run codec-server      # ...requiring "Authorization: Bearer <token>" (lesson 3.2)

# Bookings (in app/)
npm run client -- Ada harbor 1101 "gate code 4417, ring twice"     # customer, zone, order number, instructions
npm run client -- Ada harbor 2301 "ring twice" manifest.txt        # ...plus a manifest file (lesson 2.3)
npm run status -- delivery-order-1101         # status and result, decoded by the app's own data converter
npm run payloads -- delivery-order-1101       # every payload exactly as the Service stores it
npm test                                      # all tests (needs .keys.env from lesson 2.2 on)

# Keys (in app/); every form prints key IDs only, never values
npm run keygen                                # create .keys.env with key-1 current
npm run keygen -- --add                       # add the next key; the current key doesn't change
npm run keygen -- --use key-2                 # make key-2 the key new data is encrypted with
npm run keygen -- --retire key-1              # stop loading key-1 (moved to .keys.retired.env)
npm run keygen -- --restore key-1             # bring it back
npm run keygen -- --list                      # which keys exist, which is current, which are retired

# Reading encoded histories with the CLI
temporal workflow show --workflow-id ID --detailed                                    # raw: base64 and ciphertext
temporal workflow show --workflow-id ID --codec-endpoint http://localhost:4546        # decoded by your Codec Server
temporal workflow show --workflow-id ID --codec-endpoint http://localhost:4546 --codec-auth "Bearer <token>"
temporal workflow show --workflow-id ID --output json > histories/ID.json             # save for a replay test
temporal options                              # global options, including --codec-endpoint, --codec-auth, --codec-header
# TEMPORAL_CODEC_ENDPOINT and TEMPORAL_CODEC_AUTH set the same for every command.

# Search Attributes (lesson 3.4)
temporal operator search-attribute create --name CustomerName --type Keyword
temporal workflow list --query "CustomerName='Ada'"
temporal workflow list --query "ExecutionStatus='Running'"     # the guard before changing the data converter
```

Base64 you'll meet in `--detailed` output: `anNvbi9wbGFpbg==` is `json/plain`,
`YmluYXJ5L2VuY3J5cHRlZA==` is `binary/encrypted`, `a2V5LTE=` is `key-1`, `a2V5LTI=` is `key-2`.

## The shape of the app

```
app/src/
  shared.ts              Task Queue name and types            (safe for Workflow code)
  config.ts              addresses and key loading            (never imported by Workflow code)
  workflows.ts           Workflow Definitions                 (deterministic; sees only plaintext)
  activities.ts          Activity Definitions                 (I/O lives here)
  worker.ts, client.ts, status.ts                             (each uses the data converter)
  data-converter.ts      the app's data converter             (empty until lesson 2.1)
  payload-converter.ts   keeps Dates as Dates                 (lesson 2.1)
  crypto.ts              AES-256-GCM helpers, key lookup      (given)
  encryption-codec.ts    encrypts every payload               (lesson 2.2)
  compression-codec.ts   compresses every payload             (lesson 2.3)
  codec-server.ts        decodes for the CLI and Web UI       (lessons 3.1, 3.2)
  failure-converter.ts   encodes error messages               (lesson 3.3)
  payloads.ts            the raw payload viewer               (given)
  bundle.ts              writes the Workflow bundle, with the converter paths
  *.test.ts              tests
app/.keys.env            your keys: git-ignored, never shared, never read by the tutor
```

## From Temporal 101 and 102, in one line each

- **Workflow**: your business process as code; each run is a Workflow Execution, named by a Workflow ID.
- **Activity**: a step that touches the outside world and may fail; Temporal retries it by its Retry Policy.
- **Worker**: your process that polls a Task Queue and runs your Workflow and Activity code.
- **Task Queue**: the named queue that connects starters and Workers (`parcel-pigeon`).
- **Temporal Service**: stores histories, keeps time, hands out tasks; never runs your code.
- **Event History**: the append-only record of one Workflow Execution, payloads included.
- **Replay**: re-running Workflow code against its history to rebuild state, without redoing finished steps.
- **Workflow Task failure**: a bug in Workflow code (or an undecodable input); the Workflow stays Running and the task is retried.
- **Workflow sandbox**: the isolated environment Workflow code runs in; no network or file access.
