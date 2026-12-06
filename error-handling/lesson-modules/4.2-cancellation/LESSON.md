# Lesson 4.2: Canceling a Booking

**Covers (Crafting an Error Handling Strategy):** Canceling a Workflow Execution, cleanup in a
canceled Workflow (`CancellationScope.nonCancellable`), how cancellation reaches a running Activity
(heartbeats), terminating and when it's right (hands-on exercise 3, the cancel half)
**Time:** about 25 to 30 minutes
**Starts from:** `checkpoints/after-4-1/`; all four processes running; payment service in `normal`.
**Ends at:** `checkpoints/after-4-2/` (the finished app).

## Learning goals

By the end the learner can:
- Say what a canceled Workflow's code can still do, and make its compensations run anyway.
- Make a long Activity stop promptly when its Workflow is canceled, and make the Workflow wait for
  it to stop before undoing.
- Choose between cancel and terminate.

---

## Step 0: State check (instructor)

Compare `app/src/` with `checkpoints/after-4-1/`. `npm test`: ten passing, one pending.
`curl -s localhost:4546/health` should report `"mode":"normal"`. Order numbers: 4251, 4252, 4253.
(Not 4201: Temporal 102 used it.)

## Step 1: Canceling, and what the Workflow sees

SAY: Operations: "A customer canceled, and we kept their money and their courier." A booking is
canceled with `temporal workflow cancel` (or the client's `handle.cancel()`).

Catch-up branch: **cancel** is a request: the Workflow code is told (whatever it's waiting on
throws a `CancelledFailure`), may clean up, and closes as **Canceled**. **Terminate** is a forced
stop: no Workflow code runs at all, and it closes as **Terminated**. If `PROGRESS.md` says they
took 102 here, they ran both in 102's lesson 2.3; one line is enough. Otherwise two or three
sentences. Keep this turn short: the complaint, the catch-up, the ASK.

ASK: "With 4.1's Saga in place, cancel a booking during its 30-second wait. Predict: do the refund
and the release run? What status does it end with?"

STOP

## Step 2: Break it on purpose

EXPECT: the Worker prints a `WARN` and an `ERROR` line or two from the undo loop. Don't explain
them before the run; you'll read them together afterwards.

DO (learner): book, and after the Worker logs `Receipt written; waiting before the follow-up`
(about 10 seconds in, after dispatch), cancel it from another terminal:

```bash
npm run client -- Ada harbor 4251
```

```bash
temporal workflow cancel --workflow-id delivery-order-4251
```

The CLI says `Canceled workflow`; the client says `Booking failed: Workflow canceled` (a cancel
also reaches the client as a `WorkflowFailedError`). `temporal workflow list`: **Canceled**.

DO (learner):

```bash
curl -s "localhost:4546/charges?reference=delivery-order-4251"
curl -s localhost:4545/assignments
```

The charge is `"refunded":false`, and courier 5 is still held for 4251. (The list also shows
couriers held by bookings that completed in earlier lessons, such as 3401; nothing releases a
delivered order, and this stand-in courier service lets one courier be held for several orders at
once. Look for 4251.)

ASK: "Look at the Worker's lines for 4251: `Booking did not complete; undoing its steps
(steps=2)`, then two `An undo step failed (error=Workflow cancelled)`. The `catch` did run. So why
did both undo steps fail?"

STOP

SAY: Once a Workflow is canceled, its code runs in a canceled **cancellation scope**: anything new
it starts there (an Activity, a Timer) is canceled at once. `temporal workflow show` confirms it:
after `WorkflowExecutionCancelRequested` and `TimerCanceled` comes `WorkflowExecutionCanceled`,
with no `ActivityTaskScheduled` for either undo; they were canceled before they were ever
scheduled.

## Step 3: Shield the cleanup

SAY: `CancellationScope.nonCancellable(fn)` runs `fn` in a scope that ignores the outer
cancellation. Cleanup belongs there.

DO: in `app/src/workflows.ts`, add `CancellationScope` to the import from
`@temporalio/workflow`, and in the outer `catch`, wrap the loop: replace everything inside that
`catch`, from the `log.warn('Booking did not complete; undoing its steps', ...)` line through
`throw err;`, with the lines below (the `catch (err) {` line and its closing `}` stay):

```typescript
    log.warn('Booking did not complete; undoing its steps', { steps: compensations.length });
    // If the booking was canceled, this code runs in a canceled scope, where every new Activity is
    // canceled at once. Undoing must run anyway, so shield it from the cancellation.
    await CancellationScope.nonCancellable(async () => {
      for (const compensate of compensations) {
        try {
          await compensate();
        } catch (undoErr) {
          // Keep going: one undo failing must not stop the others. Logged so a person can follow up.
          log.error('An undo step failed', { error: undoErr });
        }
      }
    });
    throw err; // the booking still fails (or is canceled), with the original reason
```

DO (learner): `npm run typecheck`, restart the Worker. Then clean up 4251 by hand, as an operator
would:

```bash
curl -s -X POST localhost:4546/refunds -H 'content-type: application/json' -d '{"reference":"delivery-order-4251"}'
curl -s -X POST "localhost:4545/release?order=delivery-order-4251"
```

They answer `{"reference":"delivery-order-4251","refunded":1}` and
`{"order":"delivery-order-4251","released":true,"courier":5}`.

## Step 4: Cancel during dispatch

SAY: Now a harder moment: cancel while couriers are still being asked.

ASK: "Booking 4252, canceled while the Worker is logging `Asking courier` lines. Predict what the
Worker does, and whether any courier ends up held."

STOP

DO (learner): pre-type `temporal workflow cancel --workflow-id delivery-order-4252` in a spare
terminal without pressing Enter, run `npm run client -- Ada harbor 4252`, and press Enter on the
`Asking courier (courier=2)` line (any of couriers 1 to 4 works).

Expect the Worker to undo at once (`Courier released (released=false)`, nobody had accepted
yet; `Charges refunded (refunded=1)`), and the booking to close **Canceled**. But the `Asking
courier` lines kept coming: 3, 4, 5, then `Courier accepted (courier=5)`.

DO (learner): `curl -s localhost:4545/assignments`. Courier 5 is held for a canceled booking.
Clean it up in the same turn: `curl -s -X POST "localhost:4545/release?order=delivery-order-4252"`
(it answers `"released":true,"courier":5`).

ASK: "Why did dispatch keep going after the booking was canceled?"

STOP

SAY: Two reasons. First, an Activity runs on a Worker, far from the Service; the only way it hears
about a cancellation is in the answer to a **heartbeat**. The SDK then marks the Activity as
canceled, but nothing in `dispatchCourier` looks at that, so it carried on. Second, by default
the Workflow doesn't wait for a canceled Activity to stop (`cancellationType` `TRY_CANCEL`): it
moved straight on to the undo steps, so the release ran before courier 5 accepted.

## Step 5: Make dispatch listen, and wait for it

SAY: `cancellationSignal()` from `@temporalio/activity` is an `AbortSignal` that fires when the
Activity is canceled; `fetch` accepts one, so an ask in flight stops at once. And
`cancellationType: 'WAIT_CANCELLATION_COMPLETED'` makes the Workflow wait until the Activity has
really stopped before its `catch` runs, so the release can't come before a late acceptance.

DO: in `app/src/activities.ts`, add `cancellationSignal` to the import from
`@temporalio/activity`, and change the `fetch` in `dispatchCourier`:

```typescript
    // If the booking is canceled, the next heartbeat brings the news, and this signal stops the ask in flight.
    const response = await fetch(`${COURIER_URL}/dispatch?${params}`, { signal: cancellationSignal() });
```

DO: in `app/src/workflows.ts`, in the dispatch options, after `heartbeatTimeout`:

```typescript
  // On cancel, wait until the Activity has really stopped, so no courier can accept after we release.
  cancellationType: 'WAIT_CANCELLATION_COMPLETED',
```

DO (learner): `npm run typecheck`, restart the Worker.

## Step 6: Cancel during dispatch, again

ASK: "Same move with 4253. Predict the order of events in the courier service's log."

STOP

DO (learner): pre-type `temporal workflow cancel --workflow-id delivery-order-4253`, run
`npm run client -- Ada harbor 4253`, press Enter on an `Asking courier` line.

EXPECT (before the run): the asks may not stop at once. The cancel reaches the Activity only
with its next heartbeat that actually goes out, and 3.4 showed those are throttled to one per 4
seconds, so one or two more `Asking courier` lines after the cancel are normal.

After the run, when you compare with their prediction: the asks stop within about two to four
seconds of the cancel. Usually the courier log then says `caller hung up while asking courier N
about delivery-order-4253; nothing held`; if that courier was answering just then, it logs
`declined` and the asks simply stop. Then comes `release delivery-order-4253: no courier was
held`; the payment log refunds 1 charge; the booking is **Canceled**; `curl -s
localhost:4545/assignments` holds nobody for 4253. The Worker prints no line for the canceled
Activity itself, only the undo lines.

DO (learner): `temporal workflow show --workflow-id delivery-order-4253`.

ASK: "Between `WorkflowExecutionCancelRequested` and `WorkflowExecutionCanceled`, what happens to
the dispatch Activity, and what runs after that?"

STOP

(After the charge: `WorkflowExecutionCancelRequested`, `ActivityTaskCancelRequested`, then
`ActivityTaskCanceled` a few seconds later, then two more Activities (the undo steps,
`releaseCourier` then `refundCharges`; the plain view doesn't print names), then
`WorkflowExecutionCanceled`. The dispatch's `ActivityTaskStarted` is listed just before its
`ActivityTaskCanceled`, with an earlier time: a started event is written when the attempt ends.
`ActivityTaskCanceled` before the undo Activities is the proof that
`WAIT_CANCELLATION_COMPLETED` worked.) Keep that answer to the history alone; the next two
lines belong to Step 7's SAY.

## Step 7: What about terminate?

ASK: "Suppose you had *terminated* 4253 during its 30-second wait instead. Predict: status,
refund, courier."

STOP

SAY: **Terminated**, no refund, courier still held, and the Worker logs nothing: no Workflow code
runs on terminate, so no `catch` and no compensations; the client prints `Booking failed: <the
reason>`. Terminate is the last resort, for a Workflow whose code can't respond: stuck on a bug,
in a loop, or started by mistake. Then cleanup is on you, as in Step 3. Cancel is the way to stop
a booking. From code, the SDK's client does both: `handle.cancel()` and
`handle.terminate(reason)`.

NO BROWSER: the CLI commands are the path. With a browser, a Workflow's page in the Web UI at
http://localhost:8233 has Request Cancellation and Terminate actions, and shows the same history.
Mention it in one line in the same turn as the SAY above.

## Wrap-up

Silently compare `app/src/` with `checkpoints/after-4-2/`, check that `curl -s
localhost:4545/assignments` holds nobody from this lesson, and check the payment mode is `normal`.
Fix any difference before the wrap-up, and don't report a match or list what you checked.

Update `PROGRESS.md` (check off 4.2 with today's date).

SAY (under 80 words): a canceled Workflow's code still runs, but new work in it is canceled, so
cleanup goes in `CancellationScope.nonCancellable`; a running Activity hears of cancellation only
through heartbeats and must act on it; terminate runs no code at all. Next, lesson 4.3: the
wrap-up. Say "start lesson 4.3".

STOP
