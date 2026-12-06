# Lesson 3.3: A Bad Deploy

**Covers (Temporal 102):** Making changes to Workflow code that break compatibility, the
non-determinism error, how to spot it, resetting a Workflow Execution, recovering by deploying
compatible code
**Time:** about 30 minutes
**Starts from:** `checkpoints/after-2-3/`; dev server, courier service, and one Worker running.
**Ends at:** `checkpoints/after-2-3/` (the bad change is rolled back).

## Learning goals

By the end the learner can:
- Recognize a non-determinism error in the Worker output and in the Event History.
- Explain why the change broke Workflows that were already running but not new ones.
- Recover a stuck Workflow with `temporal workflow reset`, and by deploying compatible code.
- Say why a rollback can break Workflows too, and what tools exist for changing Workflows safely.

---

## Step 0: State check (instructor)

Compare `app/src/` with `checkpoints/after-2-3/`. Exactly one Worker should be running (two
Workers would make the timing in Step 3 confusing). Use the CLI to start bookings in this lesson,
so no client is left waiting on a Workflow that gets reset.

## Step 1: The request

SAY: Accounting has a new rule: since a customer can still cancel during the waiting period,
don't write the receipt until it's over. The change looks harmless: move `writeReceipt` below the
`sleep`.

ASK: "Lesson 3.2 ended with this exact change as option (c). Before deploying: what do you expect
to happen to bookings that are in the middle of their wait when the new Worker starts?"

STOP

## Step 2: Make the change, but don't deploy yet

DO: in `workflows.ts`, reorder the end of `bookDelivery`: replace everything from the
`const confirmation = ...` line through `return { confirmation, receiptPath };` with the block
below. The lines above it (`Booking started`, `getQuote`, `Quote received`) stay.

```typescript
  const confirmation = `${request.customer}, your parcel to ${quote.zone} costs ${quote.price} and arrives in about ${quote.eta}.`;
  log.info('Waiting before the follow-up', { delay: FOLLOW_UP_DELAY });
  await sleep(FOLLOW_UP_DELAY);
  const receiptPath = await writeReceipt({
    workflowId: workflowInfo().workflowId,
    customer: request.customer,
    confirmation,
    instructions: request.instructions,
  });
  await sendFollowUp({ workflowId: workflowInfo().workflowId, customer: request.customer });
  log.info('Booking complete');
  return { confirmation, receiptPath };
```

Save it, and run `npm run typecheck`. **Don't restart the Worker yet**: the running Worker still
has the old code. The next step needs timing: two bookings on the old code, then the deploy while
they're in their 30-second wait.

STOP

## Step 3: Deploy mid-flight (REQUIRED)

DO (learner): start two bookings. Wait until the Worker has logged `Receipt written; waiting before
the follow-up` for both (a second or two; that's the old code's line), then restart the Worker
(Ctrl+C, `npm run worker`) within 30 seconds of the starts:

```bash
temporal workflow start --type bookDelivery --task-queue parcel-pigeon --workflow-id delivery-order-3301 --input '{"customer":"Bo","zone":"harbor"}'
temporal workflow start --type bookDelivery --task-queue parcel-pigeon --workflow-id delivery-order-3302 --input '{"customer":"Cy","zone":"midtown"}'
```

Then, once the new Worker is up, start a third booking on the new code:

```bash
temporal workflow start --type bookDelivery --task-queue parcel-pigeon --workflow-id delivery-order-3303 --input '{"customer":"Di","zone":"uplands"}'
```

If the Worker wasn't restarted within 30 seconds of the first two starts, they finished on the old
code; terminate nothing, just repeat with IDs 3311 and 3312.

EXPECT: tell them first: about 30 seconds after the first two started, the Worker prints warnings
containing `[TMPRL1100] Nondeterminism error`, in a colored line from the SDK's core. (Timing
matters, and in testing it went three ways. Restarting after both `Receipt written` lines: the
error comes when the Timers fire. Restarting after `getQuote` but before `writeReceipt`: the error
comes as soon as the new Worker starts. Restarting before the old Worker got past `getQuote`: no
error at all, because the new code made every decision; then repeat with IDs 3311 and 3312.)

ASK: "Wait about 40 seconds, then run `temporal workflow list`. What are the three statuses?"

STOP

3301 and 3302: **Running**. 3303: **Completed**.

## Step 4: Read the error

DO (learner):

```bash
temporal workflow show --workflow-id delivery-order-3301 --detailed
```

At the end: event 21, `WorkflowTaskFailed`, with `cause: WORKFLOW_TASK_FAILED_CAUSE_NON_DETERMINISTIC_ERROR`
and the message `[TMPRL1100] Nondeterminism error: Timer machine does not handle this event:
HistoryEvent(id: 11, ActivityTaskScheduled)`.

ASK: "Translate that message using the history. What did the new code ask for, and what did the
history say happened at event 11?"

STOP

SAY: When the Timer fired, the new Worker had never seen 3301 (the old one was stopped), so it
replayed from the start. The new code asked for a Timer right after the quote; the history says
`writeReceipt` was scheduled there (event 11). The Worker can't make those agree, so it fails the
Workflow Task, and the Workflow stays Running, retrying the task, waiting for compatible code.

EXPECT: `temporal workflow describe` on 3301 shows no error message. It may show a pending
Workflow Task with a growing attempt count, or, between retries, nothing at all. The cause is in
the history and the Worker output.

ASK: "3303 ran the same new code. Why did it finish fine?"

STOP

(It never had an old history to disagree with.)

## Step 5: Way out 1, reset

SAY: The team decides to keep the new rule. For 3301, the fix is to rewind it to before the
incompatible part and let the new code take over from there. `temporal workflow reset` starts a
new run of the same Workflow ID, copying the history up to a chosen event, and terminates the old
run. Event 10 is the Workflow Task that completed right after the quote: everything before it is
the same in old and new code.

ASK: "If you reset 3301 to event 10, which steps will the new run do again, and which will it
reuse?"

STOP

(It reuses the quote, which happened before event 10. It runs the rest on the new code: Timer,
then receipt, then follow-up. So the receipt is written a second time: the old run had already
written it. That's safe only because `writeReceipt` overwrites the same file; before resetting a
real Workflow, check what the replayed steps would repeat.)

DO (learner):

```bash
temporal workflow reset --workflow-id delivery-order-3301 --event-id 10 --reason "Deployed an incompatible change: moved writeReceipt after the timer"
temporal workflow list
```

Wait about 30 seconds. The list then shows two rows for 3301: the new run **Completed**, the old
one **Terminated** (with the reason). In the new run's history (`temporal workflow show
--workflow-id delivery-order-3301`), event 10 is `WorkflowTaskFailed`: that's the reset point
marker, not a new error.

EXPECT: if a client had been waiting on the old run, it would exit with a `WorkflowFailedError`
mentioning `TerminatedFailure`; that's why this lesson uses the CLI to start bookings.

## Step 6: Way out 2, roll back

SAY: Then accounting changes its mind, and the team reverts the code. For 3302, rolling back is
the fix: old code matches its old history. But first, one more booking on the new code.

ASK: "You'll start booking 3304 on the new code, then roll the code back while it waits. Predict
what happens to 3302 and to 3304 after the rollback."

STOP

DO (learner): three parts, in this order. Editing the file first takes the hurry out of it: the
running Worker keeps the code it loaded at startup, so the change waits for the restart.

1. Put `bookDelivery` back the way it was (`writeReceipt` before the `sleep`, as in
   `checkpoints/after-2-3/workflows.ts`) and run `npm run typecheck`. Don't restart the Worker yet.
2. Start a booking. It runs on the new code, which the Worker still has loaded:

```bash
temporal workflow start --type bookDelivery --task-queue parcel-pigeon --workflow-id delivery-order-3304 --input '{"customer":"Ed","zone":"harbor"}'
```

3. Wait until the Worker logs `Waiting before the follow-up` for 3304 (the new code's line, a
   second or two after the start), then restart the Worker (Ctrl+C, `npm run worker`) within 30
   seconds of the start.

If the restart comes before that log line, the old code makes every decision and 3304 simply
completes; if it comes after the 30 seconds, 3304 finishes on the new code. Either way there's no
error to see: repeat with ID 3314 (and use 3314 in the reset below).

DO (learner): check `temporal workflow list` now and then for up to about two minutes. A stuck
Workflow Task is retried with growing gaps counted from its first failure, so 3302 may finish as
soon as the old code is back or take a minute or two (both happened in testing). Its Timer has
already fired; only the follow-up is left.

ASK: "What do 3302 and 3304 show now? Does it match your prediction?"

STOP

3302 is **Completed**: the stuck Workflow Task was retried on compatible code. 3304 is stuck
**Running** with the same kind of error, in reverse (`Activity machine does not handle this event:
HistoryEvent(id: 11, TimerStarted)`): it started on the new code, and the old code disagrees with
it.

DO (learner): rescue 3304 the same way as 3301:

```bash
temporal workflow reset --workflow-id delivery-order-3304 --event-id 10 --reason "Started on the reverted code"
```

About 30 seconds later its new run is Completed.

STOP

## Step 7: What to do instead

SAY: Changing Commands that running executions already made breaks them, in both directions.
Reset and rollback are recovery tools, not a release process. Three things prevent it:
- **Replay tests** (lesson 4.2) run saved histories against new code before deploying.
- **Versioning**: the patching API lets one Workflow Definition take the old path for old
  executions, and Worker Versioning keeps old executions on old Workers. Both are beyond this
  course; https://docs.temporal.io covers them.
- For short Workflows, letting old executions finish on old Workers while new ones go to new
  Workers on a different Task Queue (on one shared queue, new Workers would replay old ones).

ASK: "For Parcel Pigeon, where a booking lives about 30 seconds, which of those would you choose?"

STOP

(Any is defensible. With a one-day wait in real life, draining old Workers takes a day, which is
why versioning exists.)

## Wrap-up

Confirm `workflows.ts` matches `checkpoints/after-2-3/` and the Worker was restarted. Check
`temporal workflow list` shows nothing still Running from this lesson; terminate any leftover with
a reason.

Update `PROGRESS.md` (check off 3.3 with today's date).

SAY (under 80 words): changing Commands that running executions have already made breaks them, and
the non-determinism error leaves them Running until compatible code or a reset rescues them; rolling
back breaks whatever the new code started. Next, Part 4: lesson 4.1 starts testing, beginning with
Activities. Say "start lesson 4.1".

STOP
