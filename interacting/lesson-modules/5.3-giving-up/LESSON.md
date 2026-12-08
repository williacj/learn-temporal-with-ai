# Lesson 5.3: Giving Up on a Courier: Cancellation Scopes

**Covers (Interacting with Workflows):** Cancellation Scopes as a tree, `withTimeout`, telling a
timeout from a cancel with `consideredCancelled`, racing and canceling work, Activity
cancellation types
**Time:** about 10 minutes
**Starts from:** `checkpoints/after-5-2/`; dev server (with both Search Attributes), courier
service, Worker, and dispatch board running.
**Ends at:** `checkpoints/after-5-3/`.

## Learning goals

By the end the learner can:
- Put a time limit on part of a Workflow with `CancellationScope.withTimeout`.
- Tell "my own time limit ran out" from "the whole Workflow was canceled."
- Choose how a Workflow waits for an Activity's cancellation.

---

## Step 0: State check (instructor)

Compare `app/src/` with `checkpoints/after-5-2/`. Check for running bookings and offer to
terminate them, as `AGENTS.md` describes. Check the Search Attributes as in lesson 5.1's Step 0,
and that the dispatch board is running (`curl -s localhost:4546/jobs`).

## Step 1: The request

SAY: Dispatch, part two: if nobody takes a job, the customer should be told, not left waiting
forever. The booking should give up on a courier after a while: 45 seconds here, so they can
watch it (a real limit would be longer).

ASK: "Today, what does a booking do if no courier ever accepts its job?"

STOP

(It waits up to `findCourier`'s 10-minute Start-To-Close Timeout, then retries: in effect,
forever.)

SAY: In lesson 5.1, `nonCancellable` made a child scope that ignores a cancel;
`CancellationScope.withTimeout(duration, fn)` makes one that cancels *itself* when the time runs
out: a race between a Timer and the work.

ASK: "When the time runs out, the scope cancels `findCourier`. From inside the Workflow, what will
that look like, and how is it different from a customer's cancel?"

STOP

SAY: Both arrive as a cancellation error. The difference is *which* scope was canceled: on a
timeout only the child is; on a customer cancel, the root is too. `CancellationScope.current()`
returns the scope the code is running in, and its `consideredCancelled` says whether it (or a
parent) was canceled.

STOP

## Step 2: `waitForCourier`

DO: in `workflows.ts`, import `ApplicationFailure` (from `@temporalio/workflow`) and the
`CourierAssignment` and `CourierRequest` types, then add, after the `findCourier` proxy:

```typescript
// Lesson 5.3: how long a booking waits for a courier before giving up. Short so you can watch it; a real one would be longer.
const COURIER_WAIT = '45 seconds';

// Lesson 5.3: wait for a courier, but not forever.
async function waitForCourier(request: CourierRequest): Promise<CourierAssignment> {
  try {
    // A child scope that cancels itself (and so findCourier) when the time is up.
    return await CancellationScope.withTimeout(COURIER_WAIT, () => findCourier(request));
  } catch (err) {
    // Our own scope wasn't canceled, so it was the timeout: report that, not a customer cancel.
    if (isCancellation(err) && !CancellationScope.current().consideredCancelled) {
      throw ApplicationFailure.nonRetryable(`No courier accepted within ${COURIER_WAIT}`, 'NoCourier');
    }
    throw err;
  }
}
```

and in `bookDelivery`, call `waitForCourier(...)` instead of `findCourier(...)` (same argument).

ASK: "Why convert the timeout into a `NoCourier` failure right here, instead of letting the error
reach `bookDelivery`'s existing `catch`?"

STOP

SAY: Because that `catch` checks `isCancellation(err)`, and a timed-out `findCourier` passes it.
Without the conversion, a timeout is treated as a customer cancel: the customer gets a
cancellation notice, and the booking ends Failed with `Activity cancelled`, a confusing mix.

DO (learner): `npm run typecheck`, then restart the Worker.

STOP

## Step 3: Nobody accepts

ASK: "Predict: book 65301 and let nobody accept. What happens after 45 seconds: to the booking,
the board, and the customer's outbox?"

STOP

DO (learner):

```bash
temporal workflow start --type bookDelivery --task-queue parcel-pigeon --workflow-id delivery-order-65301 --input '{"customer":"Ada","zone":"harbor"}' --search-attribute 'DeliveryZone="harbor"'
```

and wait about a minute.

At 45 seconds the Worker logs
`WARN [delivery-order-65301] Workflow failed (error=No courier accepted within 45 seconds)`, and
a few seconds later (the Activity's next heartbeat) `Activity canceled; job withdrawn`. The
booking is `Failed`; `temporal workflow result --workflow-id delivery-order-65301` shows
`No courier accepted within 45 seconds`. The board says `withdrawn`. No cancellation notice.

DO (learner): `temporal workflow show --workflow-id delivery-order-65301`: a `TimerStarted` right
next to the Activity's `ActivityTaskScheduled` (the race starts), then `TimerFired`,
`ActivityTaskCancelRequested`, and `WorkflowExecutionFailed`.

STOP

## Step 4: The customer cancels first

ASK: "Now book 65302 and cancel it 10 seconds in, during the courier wait. Which path runs: the
`NoCourier` one or the cancellation one? Why?"

STOP

DO (learner): book 65302 (as above), wait about 10 seconds, `npm run cancel -- 65302`.

STOP

The booking is `Canceled`, the notice is sent, and the job is withdrawn within a few seconds.
The history shows `WorkflowExecutionCancelRequested`, then `ActivityTaskCancelRequested` and
`TimerCanceled`, the notice Activity, and `WorkflowExecutionCanceled`.

SAY: Compare with their prediction. The root scope's cancellation passed down into the child: it
canceled the Activity and the child's Timer. `consideredCancelled` was true, so no `NoCourier`;
the outer `catch` sent the notice as before.

ASK: "Which two events in 65302's history, between the cancel request and the notice, show the
cancellation reaching inside `waitForCourier`?"

STOP

(`ActivityTaskCancelRequested` and `TimerCanceled`.) Confirm in a sentence, then give Step 5 in
the same message; together they stay well under 150 words.

## Step 5: Other scope tools

SAY: Two more tools, sketched in `CHEATSHEET.md`; this app doesn't need them.
`new CancellationScope()` with `scope.run(fn)` gives a scope you cancel yourself with
`scope.cancel()`, for example to race two pieces of work and cancel the loser.
`CancellationScope.current().cancelRequested` is a promise that rejects when the scope is
canceled, to react without awaiting something cancellable.

ASK: "Where in Parcel Pigeon might racing two things be useful?"

STOP

## Step 6: How long should the Workflow wait for the Activity?

SAY: When 65301 gave up, the Workflow failed at once, and the Activity withdrew the job a few
seconds later.
That's the default, `ActivityCancellationType.TRY_CANCEL`: ask for the cancel, don't wait.
`WAIT_CANCELLATION_COMPLETED` waits until the Activity has actually finished canceling;
`ABANDON` doesn't even ask the Activity.

ASK: "Predict: with `WAIT_CANCELLATION_COMPLETED`, cancel a booking during the wait. In which
order will the Worker log `Activity canceled; job withdrawn` and `Booking canceled; telling the
customer`?"

STOP

DO: temporarily, in the `findCourier` options, add
`cancellationType: ActivityCancellationType.WAIT_CANCELLATION_COMPLETED,` (import
`ActivityCancellationType` from `@temporalio/workflow`). `npm run typecheck`, restart the Worker,
book 65303, cancel it after a few seconds.

The Worker logs `Activity canceled; job withdrawn` first, then `Booking canceled; telling the
customer` and `Cancellation notice sent`. The history has `ActivityTaskCanceled` (typically about 2
seconds after the cancel request) before the notice Activity and `WorkflowExecutionCanceled`.

SAY: With `TRY_CANCEL` the order was the reverse. Waiting is right when cleanup must finish before
the Workflow moves on; here, the default is fine.

DO: remove the `cancellationType` line and its import, `npm run typecheck`, restart the Worker.

STOP

## Step 7: The test

ASK: "Will the existing tests pass with the 45-second limit in place?"

STOP

DO (learner): `npm test`: `10 passing`, `1 pending`. The mocked `findCourier` answers at once,
so the limit is never reached.

DO: add the `NoCourier` test from `checkpoints/after-5-3/workflows.test.ts` (in **You drive**
mode, copy the file; two turns, as `AGENTS.md` says). What's new: its `findCourier` mock fails every attempt
with a "benign" `ApplicationFailure` (expected failures that are logged quietly), so it's retried
until the 45-second scope runs out; time skipping makes that instant. It asserts a
`WorkflowFailedError` caused by an `ApplicationFailure` of type `NoCourier`, and no notice.

SAY (only if they ask why the mock doesn't just wait): the time-skipping server doesn't skip time
while an Activity is running, so a mock that simply waits makes the test take 25 to 45 real
seconds.

EXPECT: a multi-line `[WARN] Workflow failed { error: ApplicationFailure: No courier accepted
within 45 seconds ...` block. It's the expected failure.

DO (learner): `npm test`: `11 passing`, `1 pending`, and
`(the 45-second courier wait took ... ms)` with a few dozen milliseconds.

STOP

## Wrap-up

Compare `app/src/` with `checkpoints/after-5-3/` (no `cancellationType` left).
Do this silently: mention it only if something differs, and fix that before the wrap-up
message.

Update `PROGRESS.md` (check off 5.3 with today's date).
Don't mention either in the wrap-up message.

SAY (under 80 words): `withTimeout` races part of a Workflow against a Timer in a child scope;
`consideredCancelled` tells your own timeout from a cancel from above; the cancellation type
decides whether the Workflow waits for the Activity. Next, Part 6: lesson 6.1 stops polling and
lets the courier's app finish the Activity itself. Say "start lesson 6.1".

STOP
