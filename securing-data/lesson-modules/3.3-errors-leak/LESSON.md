# Lesson 3.3: Errors Leak Too

**Covers (Securing Application Data):** Failure converters, encoding failure messages and stack
traces (hands-on exercise 1, failure part)
**Time:** about 10 minutes
**Starts from:** `checkpoints/after-3-2/`; dev server, courier service, Worker, and Codec Server
(no token) running. **Ends at:** `checkpoints/after-3-3/`, the finished app.

## Learning goals

By the end the learner can:
- Show that failure messages and stack traces are stored in plain text even with a payload codec.
- Turn on a failure converter that moves them into an encoded payload, and say what stays plain.
- Say why the better fix is not to put customer data into errors at all.

---

## Step 0: State check (instructor)

Compare `app/src/` with `checkpoints/after-3-2/`. Order numbers in this lesson: 3301 to 3303.

## Step 1: A teammate's change

SAY: The couriers' handheld app shows at most 200 characters of instructions, so a teammate added a
rule: longer instructions fail the booking, on purpose, with a non-retryable `ApplicationFailure`
of type `InstructionsTooLong`. To help support, the message repeats the text that was rejected.
It's been merged, with a test, and it's in `checkpoints/start-3-3/`.

DO: tell the learner you'll copy the teammate's two changed files, `workflows.ts` and
`workflows.test.ts`, from `checkpoints/start-3-3/` into `app/src/`, and ask if that's OK. Copy only
those two: the rest of `start-3-3` is the reference code, and copying it would replace their own
codec and Codec Server. (If they've changed `workflows.ts` themselves beyond the lessons, show the
teammate's additions instead and let them merge.)

STOP

DO: once they agree, copy the two files. Have them read the new check at the top of `bookDelivery` in
`workflows.ts` (the `MAX_INSTRUCTIONS` constant and the `throw`) and the new test at the end of
`workflows.test.ts`.

DO (learner): `npm test` (20 passing), then restart the Worker.

## Step 2: Predict, then run

ASK: "Every payload is encrypted. A booking now fails because its instructions, which hold a gate
code, are too long. Will the *error message* in the history be encrypted too?"

STOP

DO (learner), in a spare terminal (one long line; the instructions are 224 characters):

```bash
npm run client -- Ada harbor 3301 "Gate code 4417. Go through the side gate, past the bins, and up the iron stairs to the second floor. Ring twice and wait; the receptionist is often on the phone. If nobody answers, leave it with the porter at the front desk."
```

EXPECT: within about a second, the client prints a long `WorkflowFailedError: Workflow execution
failed` with a cause `ApplicationFailure: Instructions too long for the courier app: "Gate code
4417. ...`. That failure is the teammate's rule working.

DO (learner), with no codec endpoint, the way anyone with access to the Service would look:

```bash
temporal workflow show --workflow-id delivery-order-3301
```

They see `Status FAILED`, a `Message:` with the whole gate code in it, and a `StackTrace:` that
repeats the message and lists file paths from the Worker's machine.

DO (learner): `npm run payloads -- delivery-order-3301`. The input is still `binary/encrypted`.

SAY: Codecs encode *payloads*. A failure's message and stack trace aren't payloads: they're plain
fields of the failure, stored as text. So the input is safe and the error that quotes it isn't,
and the stack trace adds details about their servers for free.

## Step 3: A failure converter

SAY: Besides the payload converter, a data converter has a **failure converter**: it turns errors
into the failures stored in the history, and back. The SDK's default one has an option,
`encodeCommonAttributes`, that moves the message and stack trace into an encoded payload, which the
codecs then compress and encrypt like any other, leaving the placeholder message
`Encoded failure` in their place.

ASK: "You've met three parts of the data converter now: the payload converter, the codecs, and this
failure converter. Which part does the actual encrypting of an error's message once this option is
on?"

STOP

(The codecs. The failure converter only moves the text into a payload; the codecs encrypt it like
any other.)

DO: create `src/failure-converter.ts`:

```typescript
// A failure converter that moves error messages and stack traces into an encoded payload
// (lesson 3.3), so the payload codecs (compression, encryption) process them like any other data.
// Like the payload converter, it's also used inside the Workflow sandbox, so data-converter.ts
// gives its path.
import { DefaultFailureConverter } from '@temporalio/common';

export const failureConverter = new DefaultFailureConverter({ encodeCommonAttributes: true });
```

In `data-converter.ts`, after the `payloadConverterPath` line:

```typescript
  // Error messages and stack traces go through the codecs too (lesson 3.3).
  failureConverterPath: require.resolve('./failure-converter'),
```

SAY: A path again, for the same reason as the payload converter: Workflow code creates failures
inside the sandbox. The export must be named `failureConverter`. `bundle.ts` already passes this
path to the production build.

DO (learner): `npm run typecheck`. Guard: the 3301 client has exited, and
`temporal workflow list --query "ExecutionStatus='Running'"` is empty. Restart the Worker
(the webpack output now lists `./src/failure-converter.ts`).

STOP

## Step 4: Check it

ASK: "Same booking again as 3302. Predict three things: what the client prints, what
`temporal workflow show` shows as the message, and what the *Worker's* terminal shows."

STOP

EXPECT: the 3302 booking fails again within about a second, on purpose, with the same long client
error.

DO (learner): the Step 2 client command with order 3302, then
`temporal workflow show --workflow-id delivery-order-3302`.

Compare:
- The client still gets the real message (`Instructions too long for the courier app: "Gate code
  4417 ...`) and `type: 'InstructionsTooLong'`: it decodes with the same data converter.
- The history shows `Message: Encoded failure` and no stack trace.
- The Worker's own log line still reads `Workflow failed (error=Instructions too long ...` with the
  gate code. The failure converter protects what's stored in Temporal, not the Worker's terminal or
  log files.

DO (learner): add `--detailed`. They find `failure.encodedAttributes` with an `encoding` of
`YmluYXJ5L2VuY3J5cHRlZA==` (`binary/encrypted`) and a key ID, while
`failure.applicationFailureInfo.type: InstructionsTooLong` stays readable.

DO (learner): the same `--detailed` command with `--codec-endpoint http://localhost:4546`. Now
`failure.encodedAttributes.message` and `failure.encodedAttributes.stack_trace` are readable for
whoever may use the Codec Server.

SAY: Notice the summary's `Message:` still says `Encoded failure`. The CLI decodes the payload but
doesn't put the message back into the summary line; look under `encodedAttributes`. That's a real
cost for support, and worth knowing before turning this on.

ASK: "The error *type* stayed plain. Why might that be useful, and what does it mean for what you
put in a type name?"

STOP

(Types are for code and dashboards to match on without decoding; so a type must never contain data.
`InstructionsTooLong` is fine; `InstructionsTooLongForAda` wouldn't be.)

## Step 5: Fix the message itself

SAY: Encrypting the error is the safety net. The actual fix is not to echo customer data into
errors: they get logged, displayed, and forwarded to places no codec reaches (the Worker's log just
showed one). Say what's wrong, not what the customer wrote.

STOP

DO: in `workflows.ts`, inside the `if` that checks the instructions' length, replace the comment
`// Include the text so support can see what was rejected.` and the whole statement below it, from
`throw ApplicationFailure.nonRetryable(` through its closing `);`, with these lines (the `if` and
its closing `}` stay):

```typescript
    // Say what's wrong without repeating the customer's text: errors are stored and shown too (lesson 3.3).
    throw ApplicationFailure.nonRetryable(
      `Instructions are ${request.instructions.length} characters; the courier app shows at most ${MAX_INSTRUCTIONS}`,
      'InstructionsTooLong',
    );
```

and in `workflows.test.ts`, in the `rejects instructions the courier app cannot show` test, after
the `assert.strictEqual(err.cause.type, 'InstructionsTooLong');` line:

```typescript
          assert.ok(!err.cause.message.includes('4417'), 'the error repeats the customer\'s instructions');
```

DO (learner): `npm test` (20 passing; with the old message, that new assertion fails), then restart
the Worker.

ASK: "Book 3303 with the same long instructions. Will the gate code appear anywhere this time: the
client, the Worker's log, or the history?"

STOP

EXPECT: 3303 fails again within about a second, on purpose.

DO (learner): book 3303 with the same long instructions. The client's error now ends
`Instructions are 224 characters; the courier app shows at most 200`, and so does the Worker's log
line. The gate code appears nowhere in the error (it's still in the encrypted input).

STOP

(When they report what they saw and it matches, reply with the wrap-up itself; don't add a
"reply when ready" turn first. If it doesn't match, sort that out before the wrap-up.)

## Wrap-up

Compare `app/src/` with `checkpoints/after-3-3/`. This is the finished app.

Update `PROGRESS.md` (check off 3.3 with today's date).

SAY (under 80 words): payload codecs don't touch failure messages or stack traces; a failure
converter with `encodeCommonAttributes` encodes them, but the type stays plain and the best fix is
keeping customer data out of errors. Next, lesson 3.4: everything else the Service can always read.
Say "start lesson 3.4".

STOP
