# Lesson 4.2: Wrap-up

**Covers (Securing Application Data):** Course review, self-check, production considerations,
next steps
**Time:** about 10 minutes
**Starts from:** `checkpoints/after-3-3/`. Processes can be running or not; nothing here needs them.
**Ends with:** the course complete in `PROGRESS.md`.

## Learning goals

By the end the learner can:
- Explain, in their own words, the handful of ideas the course turned on.
- Name what a production setup adds to what they built.
- Answer Lantern & Vale's question.

---

## Step 1: What they built

SAY: Show what Parcel Pigeon's data path looks like now, against the requests in
`company-context/PARCEL_PIGEON.md`:

```
client / Worker / status / tests / bundle      all share src/data-converter.ts
  payloadConverterPath  -> payload-converter.ts        Dates survive the trip       (2.1)
  payloadCodecs         -> [compression, encryption]   AES-256-GCM, key ID in metadata (2.2, 2.3)
  failureConverterPath  -> failure-converter.ts        messages, stack traces encoded (3.3)
codec-server.ts         POST /decode, /encode; CORS; optional token           (3.1, 3.2)
keys                    PARCEL_PIGEON_KEYS, PARCEL_PIGEON_KEY_ID; rotated     (2.2, 4.1)
bookDelivery            never handles ciphertext: no encryption code in it
```

ASK: "Which of those changes do you think would be hardest to add to an app that's already been in
production for a year?"

STOP

(Any reasoned answer is fine. If they don't mention it, point out that encryption only protects
data written after it's on: everything already stored stays as it was, as booking 2201's plain
input showed in lesson 2.2.)

## Step 2: Self-check

SAY: Five questions, one at a time. It's not graded; it's to find anything worth revisiting.
Follow rule 8 strictly: before correcting anything, quote their words that are wrong. If an
answer is right but incomplete, add the missing part without calling it a mistake.

Ask each, then STOP and wait for the answer before the next:

1. "What's the difference between the payload converter and a payload codec, and where does each
   run?" (The converter turns values into payloads and back, everywhere including the Workflow
   sandbox; codecs transform payloads into payloads, such as encryption and compression, only
   outside the sandbox. Lessons 1.2 and 2.2.)
2. "Why does `data-converter.ts` give the payload converter as a path, but the codecs as objects?"
   (The converter must be bundled into the Workflow sandbox; codecs run in the Worker's own
   process. Lesson 2.1.)
3. "What can a Codec Server do, and who should be able to reach it?" (Decrypt anything encrypted
   with the keys it has, for the CLI and Web UI; only people allowed to read that data, with
   authentication, and HTTPS beyond localhost. Lessons 3.1 and 3.2.)
4. "Name three things the Temporal Service can read even with all of this on." (Any three of:
   Workflow IDs and types, Task Queues, Activity types, Signal/Query/Update names, Timer
   durations, failure types, Search Attributes, identities, timestamps, sizes, key IDs. Lesson 3.4.)
5. "You need to replace the encryption key. In what order do you do it, and what breaks if you
   skip a step?" (Add the new key to every reader first, switch second, retire the old one last
   and only when no stored data needs it; otherwise running bookings stall or readers fail with a
   missing key. Lesson 4.1.)

STOP after each question. After the last, record any topic they struggled with in `PROGRESS.md`
under "Things I found confusing," and offer to revisit that lesson.

## Step 3: Toward production

SAY: What a real deployment adds, from Temporal's docs and common practice (none of it was run in
this course). Give only the four bold heads below, one line each, then ask which matters most to
their team, and expand only the one they pick, using its detail:
- **Keys from a key management service or secrets manager**, never files on disk, with separate
  keys per environment and, if needed, per Namespace. SDK 1.27 passes codecs an experimental
  "serialization context" (including the Namespace and Workflow ID), which is where per-Namespace
  key choice could go.
- **The Codec Server behind authentication, on HTTPS**, checking each request's `X-Namespace`
  against what the caller may read. On Temporal Cloud, a Namespace Admin can set an HTTPS Codec
  Server endpoint as the default for everyone on a Namespace; the team still hosts the server and
  the keys.
- **Large payloads** stored outside the history with a reference passed instead (the claim check
  pattern); SDK 1.27's external-storage option for this is experimental.
- **Everything outside Temporal**: Worker logs, receipts, error reports, and backups get the same
  scrutiny, since encryption in the data converter doesn't touch them.

ASK: "Which of those would your team need first?"

STOP

## Step 4: Where to go next

SAY: Two or three pointers, matched to their interests:
- Temporal's docs on data encryption and Codec Servers: https://docs.temporal.io
- Temporal's own free courses at https://learn.temporal.io, which this course follows in outline.
- Related topics to learn next: talking to running Workflows (Signals, Queries, Updates, whose
  arguments go through the same data converter), error handling strategies, versioning Workflow
  code, and running on Temporal Cloud. This repository's root README lists its other courses.

## Step 5: Lantern & Vale's question 7

ASK: "Last one. Lantern & Vale's security questionnaire asked: 'Who can read our clients' names and
delivery instructions?' Write the answer Parcel Pigeon can now give, in two or three sentences."

STOP

Confirm what's right in their answer and add anything important they left out: the contents are
readable only by processes holding the keys (the app's own client, Workers, tools and Codec Server)
and the people allowed to use them; the Temporal Service, and whoever operates it, stores only
ciphertext; IDs, Search Attributes and other metadata stay readable, so none of them hold client
data; and data written before encryption was switched on is not covered. Keep the two kinds of
exception as separate points and don't mix them up:
- **Written before encryption**: booking 2201's input (lesson 2.2) and the earlier 1.x and 2.1
  bookings are plain JSON.
- **Metadata that stays readable by design**: booking 3401's `CustomerName` Search Attribute,
  which they set by hand from the CLI in lesson 3.4. 3401 itself was encrypted; the app never sets
  that attribute.

## Wrap-up

Update `PROGRESS.md`: check off 4.2 with today's date, and add a line `Course complete`.

SAY (under 80 words): congratulate them; they can now control what a Temporal application reveals
to the service that runs it. Remind them the processes can be stopped (Ctrl+C in each terminal),
the dev server's data goes with it, their `.keys.env` should be deleted when they no longer need
it, and `CHEATSHEET.md` stays as a reference. If anything was wrong or confusing, an issue on the
course repository helps the next learner.

STOP
