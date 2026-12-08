# Lesson 2.3: Compression and Size Limits

**Covers (Securing Application Data):** When and how to use compression, working with large
payloads
**Time:** about 10 minutes
**Starts from:** `checkpoints/after-2-2/`; dev server, courier service, and Worker running.
**Ends at:** `checkpoints/after-2-3/`.

## Learning goals

By the end the learner can:
- Write a compression codec and chain it with the encryption codec.
- Explain why the order of codecs matters, from measurements.
- Say what the payload size limit is, what happens when a start request exceeds it, and the real
  fix for big data.

---

## Step 0: State check (instructor)

Compare `app/src/` with `checkpoints/after-2-2/`. `npm run keygen -- --list` shows `key-1
(current)`. Order numbers in this lesson: 2301 to 2304.

## Step 1: Manifests

SAY: Operations' request: Lantern & Vale attach a document manifest (every document in the
envelope) to each booking. The booking carries the whole text; the receipt notes how many lines it
had.

DO: two small edits now, two more next turn.

In `shared.ts`, in `DeliveryRequest` after `pickupAt`:

```typescript
  // Added in lesson 2.3 (operations): the full text of a document manifest. Can be large.
  manifest?: string;
```

and in `ReceiptRequest` after `instructions?: string;`:

```typescript
  // Lesson 2.3: just the line count, so the Activity's input stays small.
  manifestLines?: number;
```

In `activities.ts`, in `writeReceipt`, after the `if (request.instructions) { ... }` block:

```typescript
  if (request.manifestLines) {
    lines.push(`Manifest: ${request.manifestLines} lines`);
  }
```

STOP

## Step 1b: Pass the manifest through

DO: two more edits. In `workflows.ts`, in the `writeReceipt({ ... })` call, after `instructions: request.instructions,`:

```typescript
    manifestLines: request.manifest ? request.manifest.trimEnd().split('\n').length : undefined,
```

In `client.ts`: add `import { readFileSync } from 'node:fs';` after the first import. Then, so a
fifth argument is a manifest file, replace the usage comment
`// npm run client -- <customer> <zone> [order number] [instructions]` and the whole statement
below it, both of its lines, from `const [customer = 'Ada', ...` through `process.argv.slice(2);`,
with these four lines (the pickup lines below them stay):

```typescript
  // npm run client -- <customer> <zone> [order number] [instructions] [manifest file]
  const [customer = 'Ada', zone = 'harbor', orderNumber = String(Date.now()), instructions, manifestFile] =
    process.argv.slice(2);
  const manifest = manifestFile ? readFileSync(manifestFile, 'utf8') : undefined; // lesson 2.3
```

and change `args: [{ customer, zone, instructions, pickupAt }],` to
`args: [{ customer, zone, instructions, pickupAt, manifest }],`.

DO (learner): `npm run typecheck`, then restart the Worker (the Workflow and Activity code
changed).

STOP

## Step 2: A 20 KB manifest

ASK: "The client is about to send a 20 KB manifest through the encryption codec. Will the encrypted
payload be smaller than the text, the same size, or bigger?"

STOP

DO (learner), in `app/`:

```bash
node scripts/make-manifest.mjs 20 > manifest.txt
npm run client -- Ada harbor 2301 "ring twice" manifest.txt
```

The script writes about 20 KB of realistic, repetitive lines (`00001 | Lantern & Vale | ...`).
About 30 seconds later the booking completes; its receipt says `Manifest: 202 lines`.

DO (learner): `npm run payloads -- delivery-order-2301`. Event 1's `input[0]` is
`binary/encrypted`, `key-1`, about 20,875 bytes: a little *bigger* than the text itself.

SAY: Encryption never shrinks data; the IV, the tag and the serialized metadata add a bit. The
history stores that manifest once, but it's sent again every time the history is read or
replayed, and it counts toward size limits (Step 6).

## Step 3: A compression codec

DO: create `src/compression-codec.ts`:

```typescript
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
```

SAY: Same shape as the encryption codec: wrap the whole payload, label it, pass through anything
not labeled. `payloadCodecs` is a list: on the way out, codecs run in list order; on the way in,
in reverse. So the list order decides which one sees the original data.

ASK: "Which order should it be: `[new CompressionCodec(), new EncryptionCodec()]` or the reverse?
Why?"

STOP

## Step 4: Measure both orders

SAY: No need to take it on trust. Before each change: the last client has returned, and
`temporal workflow list --query "ExecutionStatus='Running'"` is empty. (A booking still sleeping in
its timer when the order changes can't be decoded afterwards: its stored payloads were made by the
other order. In testing that failed the Workflow Task with `Unknown encoding: binary/zlib` or
`Unknown encoding: binary/encrypted`, depending on the direction of the change.)

DO (learner), one order at a time:
1. In `data-converter.ts`, add `import { CompressionCodec } from './compression-codec';` and set
   `payloadCodecs: [new CompressionCodec(), new EncryptionCodec()],`. `npm run typecheck`, restart
   the Worker, then `npm run client -- Ada harbor 2302 "ring twice" manifest.txt` and wait for it.
2. Swap to `payloadCodecs: [new EncryptionCodec(), new CompressionCodec()],`, typecheck, restart the
   Worker, book 2303 the same way and wait for it.
3. `npm run payloads -- delivery-order-2302` and `npm run payloads -- delivery-order-2303`; compare
   event 1's `input[0]` with 2301's.

They should see roughly (sizes in bytes):

| Codecs | Booking | input[0] | encoding / key |
|---|---|---|---|
| encryption only | 2301 | 20,875 | `binary/encrypted` / `key-1` |
| compress, then encrypt | 2302 | 1,877 | `binary/encrypted` / `key-1` |
| encrypt, then compress | 2303 | 20,953 | `binary/zlib` / `-` |

ASK: "Encrypt-then-compress came out slightly *bigger* than no compression at all. Why?"

STOP

SAY: Good ciphertext looks like random bytes, and random bytes have no patterns for compression to
find. Compress first, while the data still repeats, then encrypt. One side note they can see in
their own output: 2303's key column is `-`, because with the wrong order the key ID is hidden
inside the compressed bytes.

(Only if asked: tiny payloads get a little bigger with compression; and when an attacker can
influence part of the data, compressed sizes can leak hints about the rest, which is a reason some
teams skip compression for the most sensitive fields.)

DO (learner): put it back to `payloadCodecs: [new CompressionCodec(), new EncryptionCodec()],`
and add this comment on a new line under the existing 2.2 comment (`// Objects, not paths ...`),
keeping both, then typecheck and restart the Worker:

```typescript
  // Encoding runs in array order (compress, then encrypt); decoding runs in reverse (lesson 2.3).
```

## Step 5: The size limit

SAY: The Temporal Service limits the size of each payload. On the dev server, a booking whose input
is too big is refused when it starts.

DO (learner): `node scripts/make-manifest.mjs 2560 > manifest-big.txt` (about 2.6 MB of text).

DO (learner): in `data-converter.ts`, comment out *only* the compression codec:
`payloadCodecs: [/* new CompressionCodec(), */ new EncryptionCodec()],`. Encryption stays. (No
Worker restart: only the client will use this, and the client reads the file when it starts.)

ASK: "Book 2304 with the big manifest and no compression. What do you predict?"

STOP

EXPECT: within a second or so, a long error: `ServiceError: Failed to start Workflow`, with a
cause ending `3 INVALID_ARGUMENT: Blob data size exceeds limit.`

DO (learner): `npm run client -- Ada harbor 2304 "ring twice" manifest-big.txt`

DO (learner): `temporal workflow describe --workflow-id delivery-order-2304`. It says the workflow
isn't found: the refused start created nothing, so order 2304 is still free.

DO (learner): remove the comment so it's `[new CompressionCodec(), new EncryptionCodec()]` again,
and run the same client command. This time it starts, and about 30 seconds later completes; the
receipt says `Manifest: 25857 lines`. `npm run payloads -- delivery-order-2304` shows the input
compressed and encrypted at about 97,554 bytes.

## Step 6: Limits, and the real fix

SAY: The facts, from Temporal's docs: each payload is limited to 2 MB by default (configurable on
a self-hosted Service; 2 MB on Temporal Cloud), and each gRPC request to the Service to 4 MB, all
payloads in it together. Compression helped here because manifests repeat a lot.

ASK: "Would compression have saved a 3 MB manifest of *random* text, like scanned file contents
turned into base64?"

STOP

SAY: No. Random data barely compresses, just like ciphertext. In testing, 2.5 MB of random text
shrank only to about 1.9 MB (just under the limit), and 3 MB was refused even with compression. The
real fix for big data is to keep it out of the history: store the document somewhere else and pass
a reference (the "claim check" pattern). SDK 1.27 also has an experimental external-storage option
on the data converter for this; this course only mentions it.

## Step 7: Test the codec

DO: create `src/compression-codec.test.ts`. Show them the file from
`checkpoints/after-2-3/compression-codec.test.ts` (about 30 lines, no dev server needed). It builds
a 500-line repetitive manifest and has three tests: `decodes what it encoded`, `makes a repetitive
manifest much smaller` (labelled `binary/zlib` and under a fifth of the original size), and
`passes uncompressed payloads through unchanged`.

DO (learner): `npm test`. 18 passing, 1 pending.

## Wrap-up

Compare `app/src/` with `checkpoints/after-2-3/` (codecs back in `[compression, encryption]`
order).

Update `PROGRESS.md` (check off 2.3 with today's date).

SAY (under 80 words): codecs run in list order going out and reverse coming in, so compress before
encrypting; payloads are size-limited, and big data belongs outside the history. Next, lesson 3.1:
letting support read encrypted bookings again with a Codec Server. Say "start lesson 3.1".

STOP
