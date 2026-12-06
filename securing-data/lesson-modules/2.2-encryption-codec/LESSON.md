# Lesson 2.2: Encrypting Payloads

**Covers (Securing Application Data):** Working with sensitive data, an encryption codec, data
encryption methods, integrating the data converter with the client and Worker
**Time:** about 30 minutes
**Starts from:** `checkpoints/after-2-1/`; dev server, courier service, and Worker running.
**Ends at:** `checkpoints/after-2-2/`, plus the learner's own `app/.keys.env`.

## Learning goals

By the end the learner can:
- Create and protect an encryption key, and say where real keys belong.
- Write a payload codec that encrypts with AES-256-GCM and labels each payload with its key ID.
- Predict what happens when Workers and clients switch to a codec at different times.
- Say what Workflow and Activity code see once payloads are encrypted.

---

## Step 0: State check (instructor)

Compare `app/src/` with `checkpoints/after-2-1/`. `npm test` should show 10 passing, 1 pending.
Order numbers in this lesson: 2201 and 2202. Remember rule 17: never read or print the key files.

## Step 1: A key of their own

SAY: Encryption needs a key, and this course never ships one: each learner makes their own.

DO (learner), in `app/`:

```bash
npm run keygen
git check-ignore -v .keys.env
```

The first prints `Created key-1 (current) in .keys.env. Keep this file secret; it is
git-ignored.` The second prints the `.gitignore` line that matches, which proves git won't pick it
up. (Running `npm run keygen` again refuses and changes nothing.) If the folder isn't a git
repository (for example, downloaded as a zip), `git check-ignore` prints an error instead; then
just confirm `app/.gitignore` lists `.keys.env`.

STOP

SAY: The file holds two variables: `PARCEL_PIGEON_KEYS` (every key, as `id:base64`) and
`PARCEL_PIGEON_KEY_ID` (the key new data is encrypted with). `config.ts` loads it into every
process, so they don't have to export variables in four terminals. They're welcome to open it in
their own editor; you won't, and they should never paste it anywhere, this chat included. (Where
real keys belong comes in lesson 4.2.)

ASK: "Why do you think each key has an ID instead of the app just having 'the key'?"

STOP

(Accept any reasonable answer. The full answer comes in lesson 4.1: keys get replaced, and old data
must still be readable.)

## Step 2: The encryption helpers

DO: read `src/crypto.ts` together (it was shipped; about 70 lines, mostly comments).

SAY: **AES-256-GCM** is symmetric: the same key encrypts and decrypts, which fits here because the
same app does both. It's fast, and it adds an **authentication tag**: if anyone changes even one
bit of the ciphertext, decrypting fails instead of returning garbage.

ASK: "Quick check: someone edits one byte of a stored ciphertext. What does decrypting it give
you?"

STOP

(An error, not altered plaintext. That's the tag at work; a test in Step 7 proves it.)

SAY: Two more points:
- Every encryption gets a fresh random 12-byte **IV** (initialization vector). Reusing an IV with
  the same key breaks GCM's security; that's why the helper makes one each time.
- `keyById` and `currentKey` read the keys from the environment. Errors name key IDs, never key
  material.

ASK: "`encryptBytes` returns `iv | ciphertext | tag` glued together. Why must the IV be stored with
the ciphertext, even though it isn't secret?"

STOP

(Decryption needs the same IV, and it's random, so nothing else could know it.)

## Step 3: Write the codec

SAY: A **payload codec** has two methods, `encode` and `decode`, each taking and returning a list
of payloads. This one serializes the *whole* payload (metadata included, so even its original
`encoding` is hidden), encrypts it with the current key, and wraps the result in a new payload
whose metadata says `binary/encrypted` and which key was used.

DO: create `src/encryption-codec.ts`:

```typescript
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
```

In **You drive** mode, offer them the skeleton (class, method signatures, constants) and let them
fill in the two method bodies from the description before showing the rest.

DO (learner): `npm run typecheck`. Nothing uses the codec yet, so nothing else changes.

STOP

## Step 4: A rollout, done the way it often happens (REQUIRED)

SAY: In a real deployment, Workers and clients don't switch at the same instant. This step makes
that happen on purpose. Lesson 4.1 relies on what they see here.

DO (learner), in this order:
1. Stop the Worker (Ctrl+C). Leave it stopped.
2. In a spare terminal: `npm run client -- Ada harbor 2201 "gate code 4417"`. It prints
   `Started Workflow delivery-order-2201` and waits. This client started *without* any codec, so its
   input went to the Service as plain JSON, and it will read the result without a codec too.
3. In `data-converter.ts`, add `import { EncryptionCodec } from './encryption-codec';` below the
   other import, and add inside the object, after the `payloadConverterPath` line:

```typescript
  // Objects, not paths: codecs run outside the sandbox (lesson 2.2).
  payloadCodecs: [new EncryptionCodec()],
```

4. `npm run typecheck`.

ASK: "Now start the Worker: it has the codec. Predict two things: will booking 2201 complete, and
what will the waiting 2201 client print?"

STOP

EXPECT: about 30 seconds after the Worker starts, the 2201 client prints a stack trace starting
`ValueError: Unknown encoding: binary/encrypted` and exits. Warn them before they start the Worker.

DO (learner): `npm run worker`.

The Worker logs `Booking started (customer=Ada zone=harbor)` and the rest as usual, then
`Booking complete` about 30 seconds later. Then the old client fails as above.

SAY: The Worker could read the plain input because the codec's `decode` passes through anything not
marked `binary/encrypted`. But everything the Worker wrote, including the result, is encrypted, and
the old client has no codec to read it.

DO (learner): `npm run status -- delivery-order-2201`. It shows `Status: COMPLETED` and the result:
`status` is a new process, so it loaded the codec.

ASK: "So in a rollout, which should get the ability to *decode* first: the Workers, or every
client that reads results?"

STOP

(Everything that reads must be able to decode before anything starts encoding. Lesson 4.1 turns
this into the rule for key rotation.)

## Step 5: What the Service has now

ASK: "Booking 2201's input was written by the old client, and everything after by the new Worker.
In `npm run payloads`, will event 1's input be plain or encrypted? And the rest?"

STOP

DO (learner): `npm run payloads -- delivery-order-2201`

Event 1's `input[0]` is still `json/plain` with the customer's details readable (the old client
wrote it); every later payload (events 5, 7, 11, 13, 22, 24, 28) is `binary/encrypted` with
`key-1` in the key column.

SAY: That plain input stays readable forever. Encryption protects what's written after it's
switched on, never what's already there.

## Step 6: A fully encrypted booking

ASK: "Before you book 2202: every payload of it will be ciphertext in the history. When the
Workflow logs `Booking started`, which includes the customer's name, what do you predict the
Worker's log line will show?"

STOP

DO (learner): `npm run client -- Ada harbor 2202 "gate code 4417, ring twice"`. About 30 seconds
later, the usual result with the pickup time. Booking 2202 is REQUIRED: lesson 3.1 saves its
history.

SAY: `Booking started (customer=Ada zone=harbor)`. The Worker decodes before the Workflow and
Activities run, so their code only ever sees plaintext; nothing in `workflows.ts` changed. Two
consequences: their code needs no changes for encryption, and the Worker's own logs and the
receipt files are outside Temporal entirely, so protecting them is the team's job.

STOP

DO (learner): `npm run payloads -- delivery-order-2202` (all eight payloads `binary/encrypted`,
`key-1`), then:

```bash
temporal workflow show --workflow-id delivery-order-2202
```

EXPECT: the result is now unreadable: a `Result` line with metadata values like
`YmluYXJ5L2VuY3J5cHRlZA==` and long base64 data, and `ResultEncoding binary/encrypted`. The
metadata is base64: `YmluYXJ5L2VuY3J5cHRlZA==` is `binary/encrypted`, and `a2V5LTE=` is `key-1`.

NO BROWSER: that command is the CLI path. In the Web UI, the Workflow's Input and Result panels
show the same encoded payloads.

SAY: Support can't read this either now. Lesson 3.1 fixes that, safely.

## Step 7: Test the codec

DO: create `src/encryption-codec.test.ts`. Show them the file from
`checkpoints/after-2-2/encryption-codec.test.ts` (about 50 lines). It makes a throwaway key with
`randomBytes(32)` and passes it to `new EncryptionCodec(testEnv)`, so it never touches their real
keys and needs no dev server. Its five tests:
- `decodes what it encoded`
- `hides the contents and labels the key` (`binary/encrypted`, the key ID, and no `4417` in the
  data)
- `gives different ciphertext each time for the same value`
- `refuses ciphertext that was changed` (flips one bit; decoding must reject)
- `passes unencrypted payloads through unchanged`

ASK: "Suppose someone 'optimized' `encryptBytes` to use one fixed IV. Which of these five tests
would catch it?"

STOP

(`gives different ciphertext each time for the same value`. In testing, a fixed IV made exactly
that test fail.)

DO (learner): `npm test`. 15 passing, 1 pending.

SAY: From now on, `npm test` needs their `.keys.env`: the Workflow tests use the app's data
converter, which now encrypts. Without the file they fail with `No encryption keys: run npm run
keygen`.

## Wrap-up

Compare `app/src/` with `checkpoints/after-2-2/`.

Update `PROGRESS.md` (check off 2.2 with today's date).

SAY (under 80 words): a codec encrypts every payload outside the sandbox, so the Service stores
ciphertext while Workflow code sees plaintext; anything that reads must be able to decode before
anything encodes. Next, lesson 2.3: big manifests, compression, and why codec order matters. Say
"start lesson 2.3".

STOP
