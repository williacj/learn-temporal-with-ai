# Lesson 5.2: Waiting for a Courier: Heartbeats

**Covers (Interacting with Workflows):** What an Activity heartbeat is, heartbeat details,
throttling, the Heartbeat Timeout, canceling a running Activity from its Workflow
**Time:** about 25 minutes
**Starts from:** `checkpoints/after-5-1/`; dev server (with both Search Attributes), courier
service, and Worker running.
**Ends at:** `checkpoints/after-5-2/`; the dispatch board running too.

## Learning goals

By the end the learner can:
- Heartbeat from a long-running Activity, with details a retry can resume from.
- Explain how a cancel reaches a running Activity, and why it needs heartbeats.
- Use a Heartbeat Timeout to notice a dead Worker in seconds instead of minutes.

---

## Step 0: State check (instructor)

Compare `app/src/` with `checkpoints/after-5-1/`. Check for running bookings and offer to
terminate them, as `AGENTS.md` describes: a booking left waiting from lesson 5.1 doesn't crash on
this lesson's code; it quietly goes on to post a courier job it never planned, which is no
better. Check the Search Attributes as in lesson 5.1's Step 0.

## Step 1: The request

SAY: The dispatch team runs a board where couriers pick up jobs. A booking should post a job
after the receipt, wait until a courier accepts it, and only then go out for delivery. The board
is their service, with no Temporal code in it (`company-context/PARCEL_PIGEON.md` lists its API).

DO (learner): in a fourth terminal, in `app/`: `npm run dispatch`. It prints
`[dispatch] Dispatch board listening on http://localhost:4546`.

ASK: "Waiting for a courier could take a few seconds or twenty minutes. Where should that waiting
happen: in the Workflow, or in an Activity? And how would the Activity find out a courier took
the job?"

STOP

SAY (one or two sentences): in an Activity, since it talks to another service; it posts the job,
then checks the board every second until someone accepts, and an Activity that runs that long
needs a **heartbeat**.

## Step 2: What a heartbeat does

SAY: `heartbeat(details)` is the Activity telling the Temporal Service "still alive, and here's my
progress." It does three jobs:
1. **Liveness:** with a Heartbeat Timeout set, the Service notices an attempt that stops
   heartbeating and retries it, instead of waiting out the whole Start-To-Close Timeout.
2. **Progress:** the last details reported come back to the next attempt as
   `activityInfo().heartbeatDetails`.
3. **Cancellation:** a running Activity only hears that it was canceled through its heartbeats.

ASK: "Which of those three would matter most if a customer cancels while the booking waits for a
courier?"

STOP

(The third: otherwise the job stays on the board.)

## Step 3a: The board's address and the types

DO: two small edits first (in **You drive** mode, they can copy these from
`checkpoints/after-5-2/`).

1. `config.ts`:

```typescript
// The dispatch board, where bookings post jobs for couriers (lesson 5.2).
export const DISPATCH_URL = process.env.DISPATCH_URL ?? 'http://localhost:4546';
```

2. `shared.ts`: `CourierRequest` (`workflowId`, `zone`, `instructions?`) and `CourierAssignment`
(`courier`); `'awaiting-courier'` in `Stage`; `assignedCourier: string` in `BookingResult` and
`assignedCourier?: string` in `BookingStatus` (all in the checkpoint).

ASK: "Tell me when they're in, and I'll read them."

STOP

## Step 3b: `findCourier`

3. `activities.ts`: `findCourier`. The Activity is longer than most; in **You drive** mode, copy it
from `checkpoints/after-5-2/activities.ts` and read it together. The parts to read closely:

```typescript
  const earlier = activityInfo().heartbeatDetails as { checks: number } | undefined;
  let checks = earlier?.checks ?? 0;
  if (earlier) {
    log.info('Resuming after earlier checks', { checks });
  }
  // ... POST the job (posting the same job twice is harmless) ...
  try {
    for (;;) {
      // ... GET the job; if accepted, log 'Courier accepted the job' and return { courier } ...
      checks += 1;
      heartbeat({ checks });
      // The Activity version of sleep: it throws CancelledFailure if this Activity is canceled.
      await sleep(1000);
    }
  } catch (err) {
    if (err instanceof CancelledFailure) {
      // Nobody needs a courier any more: take the job off the board.
      await fetch(jobUrl, { method: 'DELETE' });
      log.info('Activity canceled; job withdrawn', { checks });
    }
    throw err;
  }
```

(`sleep`, `heartbeat`, `activityInfo`, and `CancelledFailure` come from `@temporalio/activity`.)

ASK: "If this Activity's attempt dies and a new one starts, where does it get `checks` from?"

STOP

(From the last heartbeat details that reached the Service: `activityInfo().heartbeatDetails`.)

## Step 3c: Call it from the booking

4. `workflows.ts`: its own options, after the first `proxyActivities`:

```typescript
// Lesson 5.2: finding a courier can take minutes. The heartbeat timeout notices a dead Worker within seconds.
const { findCourier } = proxyActivities<typeof activities>({
  startToCloseTimeout: '10 minutes',
  heartbeatTimeout: '5 seconds',
});
```

In `bookDelivery`: `let assignedCourier: string | undefined;` next to the handlers, include it in
the `getStatus` answer, change the receipt log line to `log.info('Receipt written', { receiptPath })`,
and at the top of the `try`:

```typescript
    // Lesson 5.2: post a job and wait until a courier takes it.
    setStage('awaiting-courier');
    const assignment = await findCourier({ workflowId: workflowInfo().workflowId, zone: request.zone, instructions });
    assignedCourier = assignment.courier;
    log.info('Courier assigned', { assignedCourier });
```

then, after `deliveredBy`, the mismatch warning, and `assignedCourier` in the result (see the
checkpoint).

DO (learner): `npm run typecheck`, then restart the Worker.

STOP

## Step 4: Book, accept, deliver

DO (learner):

```bash
temporal workflow start --type bookDelivery --task-queue parcel-pigeon --workflow-id delivery-order-65201 --input '{"customer":"Ada","zone":"harbor","instructions":"Ring twice"}' --search-attribute 'DeliveryZone="harbor"'
curl -s localhost:4546/jobs
temporal workflow describe --workflow-id delivery-order-65201
```

The board shows the job `open` (with `"hasTaskToken": false`). `describe` shows
`Pending Activities: 1`: `Type findCourier`, `State Started`, `Attempt 1`, and
`LastHeartbeatDetails` like `[{"checks":4}]`. `npm run status -- delivery-order-65201` shows
`DeliveryStage=awaiting-courier`.

ASK: "Now Rosa accepts the job on the board, and then Sam (!) delivers the parcel. What will the
Worker log?"

STOP

DO (learner): Rosa accepts, then Sam delivers:

```bash
curl -s -X POST "localhost:4546/jobs/delivery-order-65201/accept?courier=Rosa"
npm run deliver -- 65201 Sam
```

Within a second of the accept, the Worker logs `Courier accepted the job (courier=Rosa checks=...)`
and `Courier assigned (assignedCourier=Rosa)`. The delivery logs
`WARN ... Delivered by Sam, but the job was assigned to Rosa`, then the follow-up as usual.

SAY: Two facts, kept as two fields: `assignedCourier` comes from the board (who took the job),
`deliveredBy` from the Signal (who handed it over). A mismatch is worth a warning, not a failure.

STOP

## Step 5: Cancel while it waits

ASK: "Predict: book 65202 and cancel it while `findCourier` is polling. When does the booking show
Canceled, and when does the board say the job is withdrawn?"

STOP

DO (learner): book 65202 (as above, with its own ID), wait a few seconds, then
`npm run cancel -- 65202`, and watch the Worker and board logs.

The booking is Canceled at once (the notice goes out right away). The Worker logs
`Activity canceled; job withdrawn` and the board `[dispatch] job delivery-order-65202 withdrawn`
a little later, usually between 1 and 4 seconds after the cancel.

SAY: By default (`TRY_CANCEL`) the Workflow asks for the Activity's cancellation and moves on
without waiting. The cancel request reaches the Activity as the answer to a heartbeat; its `sleep`
then throws `CancelledFailure`, and the `catch` withdraws the job.

ASK: "Why did it take a few seconds, if the Activity heartbeats every second?"

STOP

SAY: **Throttling.** The Worker doesn't send every `heartbeat()` call to the Service; it sends at
most one per interval, which by default is 80% of the Heartbeat Timeout: here, 4 seconds.
`LastHeartbeatTime` in `describe` moves forward only every 4 seconds while the checks count up by
one a second. The cancel waits for the next heartbeat that actually goes out.

STOP

## Step 6: No heartbeats at all (break on purpose, REQUIRED)

ASK: "Predict: comment out both the `heartbeat({ checks })` line and the `heartbeatTimeout` line,
restart, book, and cancel. What happens to the booking, the board, and the Worker?"

STOP

DO (learner): comment out those two lines, `npm run typecheck`, restart the Worker, book 65203,
wait a few seconds, `npm run cancel -- 65203`, and watch for 15 seconds.

The booking is Canceled and the notice is sent, but the board still lists the job as open
(`curl -s localhost:4546/jobs`), and the Worker keeps logging
`Still waiting for a courier (checks=10)`, `(checks=15)`, ... for a booking that no longer exists.

SAY: Without heartbeats the Activity never hears the cancel: it's an orphan, polling forever and
holding a job open.

EXPECT: when they stop the Worker, the shutdown cancels the orphaned Activity: it withdraws the job
(`Activity canceled; job withdrawn`) and the Worker prints a `WARN` that the Activity was not found
on completion. Harmless.

DO (learner): stop the Worker (Ctrl+C), put both lines back, `npm run typecheck`, start the Worker.

STOP

## Step 7: A Worker dies mid-poll

SAY: Now the liveness job. With a 10-minute Start-To-Close Timeout, a Worker that dies would leave
the booking waiting up to 10 minutes before a retry. The Heartbeat Timeout is 5 seconds.

ASK: "Predict: book 65204; while it polls, kill the Worker's process outright (`kill -9`, no
chance to clean up), then start the Worker again. When does a new attempt start, and what does it
log first?"

STOP

DO (learner): book 65204, then find the Worker's process ID: `temporal workflow describe
--workflow-id delivery-order-65204` shows `LastWorkerIdentity <pid>@<host>` under Pending
Activities. After about 7 seconds of polling, `kill -9 <pid>` in a spare terminal. The Worker's
terminal returns to the prompt (npm may print an error line). Start it again with `npm run worker`.

The new attempt starts about 5 seconds after the last heartbeat the Service received (at once, if
the restart took longer than that). It logs `Resuming after earlier checks (checks=N)`, where N is
the last count that reached the Service, a few less than the dead attempt logged; then
`Job posted on the dispatch board`, and the board logs `re-posted (new attempt)` once. `describe`
shows `Attempt 2` and `LastFailure {"message":"activity Heartbeat timeout",...}`.

SAY: That's at-least-once in action: the job was posted twice, so the board must treat a repeat as
harmless, which it does. Accept it to finish the booking:
`curl -s -X POST "localhost:4546/jobs/delivery-order-65204/accept?courier=Rosa"`, then
`npm run deliver -- 65204 Rosa`.

STOP

## Step 8: The tests

ASK: "Will the existing tests pass?"

STOP

EXPECT: tests fail and the run takes over a minute; a long repeated error and a Mocha timeout are
part of it.

DO (learner): `npm test`.

STOP

Check, after the run: the output repeats `Activity function findCourier is not registered on this
Worker` (the mocked Activities don't include it); one test hangs until Mocha's 60-second timeout,
and another then fails with `Channel has been shut down`. Summary: `6 passing`, `1 pending`,
`3 failing`, about 73 seconds.

DO: update both test files as in `checkpoints/after-5-2/` (in **You drive** mode, copy them; two
turns, as `AGENTS.md` says). What's new: each Workflow test's mocks gain
`findCourier: sinon.stub().resolves({ courier: 'Rosa' })`, and the first asserts
`assignedCourier`. A new Activity test runs the real `findCourier` against a stand-in for `fetch`
(no board needed) and collects its heartbeats: `[{ checks: 1 }, { checks: 2 }]`. It waits a real
second between checks, so it takes about 2 seconds.

DO (learner): `npm test`: `10 passing`, `1 pending`.

SAY: Keep the dispatch board running from now on; later lessons use it.

STOP

## Wrap-up

Compare `app/src/` with `checkpoints/after-5-2/` (both heartbeat lines back).
Do this silently: mention it only if something differs, and fix that before the wrap-up
message.

Update `PROGRESS.md` (check off 5.2 with today's date).
Don't mention either in the wrap-up message.

SAY (under 80 words): heartbeats prove an Activity is alive, carry progress to the next attempt,
and are how a running Activity hears a cancel; a Heartbeat Timeout turns a dead Worker into a
retry within seconds. Next, lesson 5.3: give up on a courier after a time limit, with Cancellation
Scopes. Say "start lesson 5.3".

STOP
