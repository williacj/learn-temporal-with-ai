# Lesson 4.1: Rotating Keys

**Covers (Securing Application Data):** Key management and rotation, key IDs in payload metadata,
decrypting with old keys
**Time:** about 15 minutes
**Starts from:** `checkpoints/after-3-3/`; dev server, courier service, Worker, and Codec Server
(no token) running; `app/histories/delivery-order-2202.json` saved (lesson 3.1).
**Ends with:** no code changes; keys `key-1` and `key-2` both present, `key-2` current, nothing
retired.

## Learning goals

By the end the learner can:
- Explain why keys are rotated and how a key ID in each payload makes it possible.
- Recognize the symptoms when a reader is missing a key: in the Worker, the CLI, the Codec Server,
  the tests, and a waiting client.
- State the safe order for a rotation.

---

## Step 0: State check (instructor)

Compare `app/src/` with `checkpoints/after-3-3/`. `npm run keygen -- --list` shows `key-1
(current)` and `Retired: none`. `npm test` shows 20 passing (the replay test uses the saved 2202
history; if it's missing, the lesson still works, but Step 4's test failure won't appear). Order
number in this lesson: 4101. Rule 17 applies throughout: only `--list` output, never the files.

## Step 1: Why rotate

SAY: Lantern & Vale's policy: rotate encryption keys every quarter. Reasons: a key that leaks
exposes only what it encrypted, so a fresh key limits the damage; and a single AES-GCM key has a
safe limit on how many messages it encrypts with random IVs, about four billion (NIST SP 800-38D).

ASK: "Quick check: if key-1 leaked tomorrow, which bookings could the finder read?"

STOP

(Only what was encrypted with key-1: so far, all of them. After a rotation, only the older ones.)

SAY: The app is already built for this. Every encrypted payload carries its key ID in plain
metadata (`encryption-key-id`), and the codec decrypts with *that* key, while encrypting new data
with the current one. So rotation is a change of keys, not of code.

ASK: "Given that, what has to be true of a process's keys for it to read an old booking?"

STOP

(It still needs the old key, even after the current key changes.)

## Step 2: Set up a booking in flight

DO (learner): stop the Worker (Ctrl+C) and leave it stopped. In a spare terminal, in `app/`:

```bash
npm run client -- Ada harbor 4101 "gate code 4417"
```

It prints `Started Workflow delivery-order-4101` and waits. Its input went in encrypted with
`key-1`, and this client process loaded only the keys that existed when it started.

## Step 3: A rotation done in a hurry

SAY: Now a rotation, the way a team in a hurry might do it, following the policy to the letter:
new key, make it current, retire the old one. They run all three (key commands are always
theirs).

DO (learner):

```bash
npm run keygen -- --add
npm run keygen -- --use key-2
npm run keygen -- --retire key-1
npm run keygen -- --list
```

Each prints a short confirmation (with a reminder to restart the Worker and Codec Server); `--list`
should end with `key-2  (current)` and `Retired: key-1`. (For reference, the confirmations are
`Added key-2 ...`, `key-2 is now the current key ...`, and `Retired key-1: moved to
.keys.retired.env ...`.)

ASK: "Start the Worker now. What will happen to booking 4101, whose input was encrypted with
`key-1`?"

STOP

EXPECT: tell them before they start it: the Worker prints
`ERROR Failed to process Workflow Activation (error=No key with ID "key-1" workflowExists=false)`
once or twice straight away, with a long colored core `WARN` line mentioning `Encoded failure`. The `ERROR`
line then repeats on its own, every 10 seconds at first and then further apart. It has no
`[delivery-order-4101]` tag: the Worker couldn't even decode the input to start the Workflow code.

DO (learner): `npm run worker`.

SAY: The Worker can't decrypt the input, so the Workflow Task fails and is retried; the booking
stays Running, waiting for a Worker that has the key. Nothing is lost yet.

## Step 4: What everyone else sees

ASK: "Support runs `temporal workflow describe` on 4101. What, if anything, will tell them
something is wrong?"

STOP

DO (learner): `temporal workflow describe --workflow-id delivery-order-4101`.

SAY: Nothing obviously wrong: there's no `CloseTime` (the booking is still open) and
`Pending Activities: 0`. In this CLI version the text output of `describe` has no status line and
doesn't show a failing Workflow Task.

DO (learner): `temporal workflow show --workflow-id delivery-order-4101 --detailed`.

They find event 4, `WorkflowTaskFailed`, with `failure.message: Encoded failure` and
`failure.encodedAttributes` encrypted with key ID `a2V5LTI=`, which is `key-2`.

ASK: "The real error is `No key with ID "key-1"`. Why does the history show only `Encoded failure`?"

STOP

SAY: Their own failure converter from lesson 3.3: the Worker encrypted the error message with the
current key, `key-2`. Good for secrecy, but it hides the diagnosis from anyone without a decoder.
(There's only one `WorkflowTaskFailed` event however many attempts there are; the retries don't
add events.)

DO (learner): the same command with `--codec-endpoint http://localhost:4546`.

EXPECT: about 10 seconds, then `context deadline exceeded`. The Codec Server's log says why:
`-> 400 (No key with ID "key-2")`. It was started before `key-2` existed, and like the Worker, it
reads keys only at startup.

ASK: "Restart the Codec Server so it loads `key-2`. Will the CLI decode the history this time?"

STOP

DO (learner): restart the Codec Server and try once more. Same error after about 10 seconds; its
log now says `No key with ID "key-1"`: to show a history, the CLI needs every payload decoded,
including event 1's `key-1` input.

EXPECT: the next `npm test` fails one test, on purpose, with a long stack trace.

DO (learner): `npm test`. 19 passing, 1 failing: the replay test, with
`ReplayError: Replay failed due workflow task failure` and, just above it, the readable reason,
`No key with ID "key-1"`. Booking 2202's saved history was encrypted with `key-1`.

## Step 5: Recover

ASK: "What's the smallest change that rescues 4101 without losing anything?"

STOP

DO (learner): `npm run keygen -- --restore key-1`. It prints `Restored key-1 to .keys.env. The
current key is still key-2.` Then restart the Worker *and* the Codec Server.

ASK: "Before you look: the 4101 client in the spare terminal started before `key-2` existed, and
it's still waiting. When 4101 finishes, what will that client print?"

STOP

SAY: Watch the Worker. The failed Workflow Task is retried further and further apart, so the
booking resumes at the next retry: anywhere from a few seconds to a couple of minutes after the
restart, depending on how long ago it first failed. Then the Worker logs
`[delivery-order-4101] Booking started`, the usual steps, and the 30-second timer:
`Booking complete` follows about 30 seconds later. If nothing happens for 2 minutes, run the
`show` command again to check for a new attempt.

EXPECT: then the waiting client prints `Error: No key with ID "key-2"` and exits. The Worker
encrypted everything after the input with the current key, `key-2`, and that old client process
never loaded it.

DO (learner): `npm run status -- delivery-order-4101` (a new process, with both keys):
`Status: COMPLETED` and the result. Then `npm run payloads -- delivery-order-4101`: event 1's
input says `key-1`, and everything after it, including the `WorkflowTaskFailed` event's
`failure.encodedAttributes`, says `key-2`. One history, two keys, and the key ID is what lets a
reader cope.

DO (learner): `npm test`: 20 passing again. Optionally, the `--detailed` command with
`--codec-endpoint` now decodes everything, including the old error: `No key with ID "key-1"`.

## Step 6: The safe order (REQUIRED)

SAY: Both breaks came from doing the right steps in the wrong order. Connect it to lesson 2.2's
rollout, where the old client couldn't read what a newer Worker wrote. The safe order:

1. **Add** the new key to everything that decrypts (Workers, clients, status tools, Codec
   Servers, replay tests) and restart them, while the *old* key stays current.
2. **Switch** the current key, and restart what encrypts.
3. **Retire** the old key only when nothing still needs it: no running booking, no history you
   keep and may need to read (your retention period), no saved replay history.

ASK: "Match each break to the step that was skipped."

STOP

(The Worker couldn't read 4101's input: `key-1` was retired too early, step 3. The old client
couldn't read the result: it never got `key-2` before the Worker started using it, step 1.)

SAY: In production, keys usually live in a key management service or secrets manager, which can
keep old key versions available for decryption; the order above still applies. Their two keys
stay as they are now: both present, `key-2` current.

## Wrap-up

Check silently with `npm run keygen -- --list` that it shows `key-2  (current)`, `key-1`, and
`Retired: none`; don't report it unless something is wrong. Keep the wrap-up to the shape below,
with no recap of the key state or of `PROGRESS.md`.

Update `PROGRESS.md` (check off 4.1 with today's date).

SAY (under 80 words): a key ID in each payload lets old and new keys coexist; add new keys
everywhere first, switch second, retire last, and only when no stored data still needs the old
one. Next, lesson 4.2: the wrap-up, with a production checklist. Say "start lesson 4.2".

STOP
