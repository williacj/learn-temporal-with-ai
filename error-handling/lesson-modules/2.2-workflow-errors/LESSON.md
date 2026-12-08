# Lesson 2.2: Handling Errors in the Workflow

**Covers (Crafting an Error Handling Strategy):** Throwing errors from Workflows, Workflow Task
failures vs Workflow Execution failures, catching an Activity's failure and wrapping it, how
Temporal represents failures (the failure classes), the client side (hands-on exercise 1, the
rest)
**Time:** about 15 minutes
**Starts from:** `checkpoints/after-2-1/`; all four processes running; payment service in `normal`.
**Ends at:** `checkpoints/after-2-2/`.

## Learning goals

By the end the learner can:
- Fail a Workflow on purpose with an `ApplicationFailure`, and say why a plain `Error` doesn't.
- Catch an `ActivityFailure` in Workflow code, test its cause, and rethrow a clearer failure that
  keeps the original as its cause.
- Name the failure classes and say which one their own code throws.
- Report a failed booking in one line on the client side.

---

## Step 0: State check (instructor)

Compare `app/src/` with `checkpoints/after-2-1/`. `npm test` should show seven passing, one
pending. Order numbers for this lesson: 2201, 2202, 2203.

## Step 1: No card, no booking

SAY: Support's complaint: a booking with no card got a quote and reached the card processor
before failing with `No card "" on file`. That's a confusing reason, and the processor shouldn't
see a request we already know is bad. Fail it up front, at the very start of the Workflow, with a
clear reason.

ASK: "Where in the booking would you put that check, and why there?"

STOP

(First thing in the Workflow, before the quote or the charge, so nothing is quoted or charged for a
booking that can't go ahead. Confirm in a sentence.) In a new turn: SAY: to fail a Workflow on
purpose, throw an `ApplicationFailure` from Workflow code.

DO: in `app/src/workflows.ts`, add `ApplicationFailure` to the import from `@temporalio/workflow`,
and add this right after the `Booking started` log line:

```typescript
  if (!request.card) {
    // Fail the booking before anything is charged or booked.
    throw ApplicationFailure.create({ type: 'MissingCard', message: `${request.customer} has no card on file` });
  }
```

Then, in the `chargeCard` call, `card: request.card ?? ''` becomes `card: request.card,`
(TypeScript now knows `request.card` is a string past the `if`).

ASK: "The existing Workflow test, 'books, waits, and follows up', books Ada without a card. What
will it do now?"

STOP

(It would fail with `MissingCard`.) DO: in `app/src/workflows.test.ts`, give that test a card:
`args: [{ customer: 'Ada', zone: 'harbor', card: 'card-1111' }],`.

DO (learner): `npm run typecheck`, then restart the Worker.

## Step 2: Try it without a card

SAY: The client always sends a card, so start this booking from the CLI with exactly the input a
careless caller would send.

ASK: "Predict: status, and does anything reach the payment service?"

STOP

EXPECT: the Worker logs `WARN ... Workflow failed (error=Cy has no card on file)`.

DO (learner):

```bash
temporal workflow start --type bookDelivery --task-queue parcel-pigeon --workflow-id delivery-order-2201 --input '{"customer":"Cy","zone":"harbor"}'
temporal workflow list
```

**Failed**, within a second. Nothing in the payment log. `temporal workflow show --workflow-id
delivery-order-2201` is five events, ending in `WorkflowExecutionFailed`; with `--detailed` it
shows `failure.applicationFailureInfo.type: MissingCard` and the message.

## Step 3: What if it were a plain `Error`?

If `PROGRESS.md` says "Took Temporal 102: yes, here": ASK "In 102's lesson 1.2 you threw a plain
`Error` from Workflow code. If this `throw` were `new Error(...)`, what would booking status be,
and why?" STOP. (Running: a plain `Error` in Workflow code fails the Workflow *Task*, which
Temporal treats as a bug and retries, keeping the Workflow open for a fix.) If they answer well,
offer the run below as optional and go to Step 5 if they decline. Otherwise, everyone does Steps
3 and 4 (REQUIRED).

DO: in `app/src/workflows.ts`, inside the `if (!request.card)` block, replace the line
`throw ApplicationFailure.create({ type: 'MissingCard', ... });` with a plain error, for this
experiment only (the `if`, its comment and its closing `}` stay):

```typescript
    throw new Error(`${request.customer} has no card on file`);
```

DO (learner): `npm run typecheck`, restart the Worker.

ASK: "Predict the status of a booking started the same way now."

STOP

EXPECT: the Worker logs `WARN ... Workflow failed (error=Cy has no card on file)` again, which is
misleading wording: the Workflow has *not* failed. On the first attempt it also prints a long,
colored line from the SDK's core starting `WARN temporalio_sdk_core::worker::workflow: Failing
workflow task`.

DO (learner):

```bash
temporal workflow start --type bookDelivery --task-queue parcel-pigeon --workflow-id delivery-order-2202 --input '{"customer":"Cy","zone":"harbor"}'
temporal workflow list --query 'WorkflowId="delivery-order-2202"'
temporal workflow show --workflow-id delivery-order-2202
```

**Running**. The history stops at event 4, `WorkflowTaskFailed`. The Worker keeps logging
`Booking started` for 2202: each is a retry of the Workflow Task, and none of them adds an event to
the history. The first retry comes at once, then they back off (gaps of about 10, 10, 14, 19, 28,
49, then 77 seconds).

Give that result in one turn, then STOP. Don't explain *why* it stays open and don't give the
next action yet: that's Step 4's question. Step 4 starts a new turn.

STOP

## Step 4: Why Temporal keeps it open

If they already explained this in Step 3, skip this ASK and give the SAY in one sentence.

ASK: "Why would Temporal keep a booking open after its code threw an error, instead of failing
it?"

STOP

SAY: A plain `Error` in Workflow code looks like a bug: a typo, a null, a broken deploy. Failing
the booking would throw away a customer's order over a bug, so Temporal fails only the **Workflow
Task** and retries it, waiting for a fixed deploy. Workflow Task retries go on indefinitely, and
Retry Policies don't apply to them. An `ApplicationFailure` says "this outcome is intended," so it
fails the **Workflow Execution**: Failed, closed.

DO: put the `ApplicationFailure.create({ type: 'MissingCard', ... })` throw back, then
`npm run typecheck` and restart the Worker.

ASK: "What happens to 2202 now, without starting anything new?"

STOP

EXPECT (say it after their answer and before they check anything): it may not change at once.
The fixed code runs on the next Workflow Task retry, and since those retries back off, the wait
depends on how long 2202 has been stuck: within about 15 seconds if the fix comes within a minute
of the start, up to about two minutes if it comes four minutes in. Check `temporal workflow list`
every half minute or so; Running in the meantime is normal, not a broken fix. It fails with
`MissingCard`, because the fixed code ran on the next attempt.

## Step 5: Catching a declined card

SAY: Support's other complaint: a declined card ends in "Activity task failed," which means
nothing to a customer. In Workflow code, a failed Activity call throws an **`ActivityFailure`**,
and the Activity's own error (the `ApplicationFailure` with type `CardDeclined`) is its `cause`.
The Workflow can catch it, check the cause, and throw a clearer failure.

ASK: "Before we write it: what status would the booking have if the `catch` only logged the error
and carried on?"

STOP

SAY: Completed, with no money taken: a swallowed error. In this code TypeScript refuses it
(`error TS2454: Variable 'charge' is used before being assigned`), but not every swallowed error
is that lucky. A `catch` must either handle the failure fully or rethrow.

DO: in `app/src/workflows.ts`, add `ActivityFailure` to the import from `@temporalio/workflow`, add
`Charge` to the type import from `./shared`, and replace the whole `chargeCard` call, from
`const charge = await chargeCard({` through its closing `});`, with the lines below. The
`Payment taken` log line after it stays.

```typescript
  let charge: Charge;
  try {
    charge = await chargeCard({
      reference: workflowInfo().workflowId,
      customer: request.customer,
      card: request.card,
      price: quote.price,
    });
  } catch (err) {
    // A declined card is the customer's problem to fix, so say so plainly. Keep the original as the cause.
    if (err instanceof ActivityFailure && err.cause instanceof ApplicationFailure && err.cause.type === 'CardDeclined') {
      throw ApplicationFailure.create({
        type: 'PaymentDeclined',
        message: `${request.customer}'s card was declined`,
        cause: err,
      });
    }
    throw err; // anything else: let it fail the booking as it is
  }
```

The `Payment taken` log line stays after it.

## Step 6: The family of failures

SAY: Everything that can cross between Worker and Service is a subclass of `TemporalFailure`.
Four matter in this course: `ApplicationFailure` (the only one your code throws),
`ActivityFailure` (an Activity call failed; see its `cause`), `TimeoutFailure` (something ran out
of time), and `CancelledFailure` (canceled). There are a few more; `CHEATSHEET.md` lists them.
Don't subclass them; give an `ApplicationFailure` a `type` instead. Clients see their own class:
`WorkflowFailedError` when a Workflow fails.

ASK: "In our `catch`, why test `err.cause` and not `err` itself for `CardDeclined`?"

STOP

(The Workflow never sees the Activity's error directly; it's wrapped in an `ActivityFailure` that
says which Activity failed and how its retries ended.)

## Step 7: The client says why

DO: in `app/src/client.ts`, change the import to
`import { ActivityFailure, Client, Connection, WorkflowFailedError } from '@temporalio/client';`
and replace the three lines from `const result = await handle.result();` with:

```typescript
  try {
    const result = await handle.result();
    console.log(`Result: ${result.confirmation}`);
    console.log(`Receipt: ${result.receiptPath}`);
  } catch (err) {
    // The booking ran and failed: print why, in one line. Its full story is in the Event History.
    if (err instanceof WorkflowFailedError) {
      // An Activity's failure arrives wrapped in an ActivityFailure; its cause says what went wrong.
      const reason = err.cause instanceof ActivityFailure ? err.cause.cause : err.cause;
      console.log(`Booking failed: ${reason?.message ?? err.message}`);
      process.exitCode = 1;
      return;
    }
    throw err;
  }
```

DO (learner): `npm run typecheck`, restart the Worker (the Workflow changed too).

ASK: "Next you'll book 2203 with `card-0002`. Which message will the client print: the
processor's (`Card card-0002 was declined`) or the Workflow's (`Bo's card was declined`)?"

STOP

DO (learner):

```bash
CARD=card-0002 npm run client -- Bo harbor 2203
```

Within a second: `Booking failed: Bo's card was declined`, the Workflow's message. That's the
client working as designed: `err.cause` is now the `ApplicationFailure` the Workflow threw, not an
`ActivityFailure`, so the client prints it as is. The `ActivityFailure` branch is for failures the
Workflow passes through unwrapped (an unknown card, and later a timeout).

DO (learner): `temporal workflow show --workflow-id delivery-order-2203 --detailed`.

ASK: "In event 17, `WorkflowExecutionFailed`, follow the `cause` fields down. How many levels,
and what is each?"

STOP

Three: `PaymentDeclined` ("Bo's card was declined"), its cause the `ActivityFailure`
("Activity task failed", `chargeCard`), and its cause `CardDeclined` ("Card card-0002 was
declined"). The customer gets a clear message and support keeps the full story. Without
`--detailed`, the `Results` section shows the same three messages, one `Cause:` per level.

## Step 8: A test for it

Catch-up branch: Workflow tests use `TestWorkflowEnvironment.createTimeSkipping()` (a test server
whose clock jumps over Timers) and a real `Worker` with mocked Activities (sinon stubs), so the
Workflow's decisions are tested without any service. Read the existing test in
`workflows.test.ts` together first.

DO: in `app/src/workflows.test.ts`, add
`import { ApplicationFailure, WorkflowFailedError } from '@temporalio/client';` and a second test
inside the `describe` block:

```typescript
  it('fails with PaymentDeclined when the card is declined', async () => {
    const mocks = {
      getQuote: sinon.stub().resolves({ zone: 'harbor', price: '$8.00', eta: '30 minutes' }),
      chargeCard: sinon.stub().rejects(
        ApplicationFailure.create({ type: 'CardDeclined', message: 'Card card-0002 was declined', nonRetryable: true }),
      ),
      writeReceipt: sinon.stub().resolves('receipts/test-2.txt'),
      sendFollowUp: sinon.stub().resolves('outbox/test-2.txt'),
    } satisfies Partial<typeof activities>;

    const worker = await Worker.create({
      connection: env.nativeConnection,
      taskQueue: 'test',
      workflowsPath: require.resolve('./workflows'),
      activities: mocks,
    });

    await assert.rejects(
      worker.runUntil(
        env.client.workflow.execute(bookDelivery, {
          workflowId: 'test-2',
          taskQueue: 'test',
          args: [{ customer: 'Bo', zone: 'harbor', card: 'card-0002' }],
        }),
      ),
      (err) => {
        assert.ok(err instanceof WorkflowFailedError);
        assert.ok(err.cause instanceof ApplicationFailure);
        assert.strictEqual(err.cause.type, 'PaymentDeclined');
        return true;
      },
    );
    assert.ok(mocks.writeReceipt.notCalled);
  });
```

DO (learner): `npm test`. Eight passing, one pending.

## Wrap-up

Compare `app/src/` with `checkpoints/after-2-2/` silently (make sure the plain-`Error` experiment
is gone; fix any difference before the wrap-up, and don't report a match).

Update `PROGRESS.md` (check off 2.2 with today's date).

SAY (under 80 words): `ApplicationFailure` fails a Workflow on purpose; a plain `Error` only
fails its Workflow Task and leaves it Running for a fix; Activity failures arrive wrapped in
`ActivityFailure`, and wrapping keeps the cause. Next, lesson 3.1: tuning how Temporal retries,
and who decides what not to retry. Say "start lesson 3.1".

STOP
