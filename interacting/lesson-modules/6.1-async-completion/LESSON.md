# Lesson 6.1: Let the Courier Answer: Asynchronous Activity Completion

**Covers (Interacting with Workflows):** What asynchronous Activity completion is and when to use
it, how it compares with Signals, task tokens, `CompleteAsyncError`, completing and failing an
Activity from outside the Worker (the course's last hands-on exercise)
**Time:** about 30 minutes
**Starts from:** `checkpoints/after-5-3/`; dev server (with both Search Attributes), courier
service, Worker, and dispatch board running.
**Ends at:** `checkpoints/after-6-1/`.

## Learning goals

By the end the learner can:
- Write an Activity that hands its result over to an outside system with a task token.
- Complete or fail that Activity from a client.
- Say when to use asynchronous completion, a Signal, or a polling Activity.

---

## Step 0: State check (instructor)

Compare `app/src/` with `checkpoints/after-5-3/`. Check for running bookings and offer to
terminate them, as `AGENTS.md` describes. Check the Search Attributes as in lesson 5.1's Step 0,
and that the dispatch board is running (`curl -s localhost:4546/jobs`). Restart the board if it
has been running since an earlier day, so it starts with no old jobs.

## Step 1: The request

SAY: Engineering's complaint: 200 bookings waiting for couriers means 200 `findCourier` attempts
running on Workers, each holding an Activity slot just to ask the board "anyone yet?" once a
second. The dispatch team offers a better deal: their courier app can call Temporal itself when a
courier answers.

ASK: "Right now, what does one booking that's waiting for a courier cost the Worker?"

STOP

(A running `findCourier` attempt: an Activity slot, a request to the board every second, and a
heartbeat.)

SAY: Three ways to get a result from outside into a Workflow:
1. Poll from an Activity (lesson 5.2).
2. The outside system sends the Workflow a Signal (Part 2).
3. **Asynchronous Activity completion:** the Activity starts the work, hands the outside system a
   **task token** that identifies this attempt, and returns without a result. Later the outside
   system completes (or fails) the Activity with that token, through a Temporal client.

ASK: "What does the Workflow code have to change to use option 3, compared with 5.2?"

STOP

SAY: Almost nothing: it still awaits an Activity that returns `{ courier }`. Only the Activity and
the courier's app change.

## Step 2: `requestCourier`

DO: two edits. In **You drive** mode, offer to copy only the `requestCourier` function from
`checkpoints/after-6-1/activities.ts`, not whole files: the checkpoint already has the
`withdrawJob` fix that this lesson's cancel experiment needs to be missing.

1. `activities.ts`: replace `findCourier` with (import `CompleteAsyncError` from
`@temporalio/activity`; `heartbeat`, `sleep`, and `CancelledFailure` are no longer needed):

```typescript
// Lesson 6.1: post a job on the dispatch board with this attempt's task token, then return without a result.
// The courier's app completes (or fails) this Activity later, from outside the Worker, using the token.
export async function requestCourier(request: CourierRequest): Promise<CourierAssignment> {
  // The token identifies this attempt of this Activity. It's binary, so send it as base64 text.
  const taskToken = Buffer.from(activityInfo().taskToken).toString('base64');
  const posted = await fetch(`${DISPATCH_URL}/jobs`, {
    method: 'POST',
    body: JSON.stringify({ id: request.workflowId, zone: request.zone, instructions: request.instructions, taskToken }),
  });
  if (!posted.ok) {
    throw new Error(`Dispatch board returned HTTP ${posted.status}`);
  }
  // Never log the token: anyone who has it can complete this Activity.
  log.info('Job posted; waiting for a courier to answer');
  // Not a failure: it tells the Worker "the result will come from somewhere else".
  throw new CompleteAsyncError();
}
```

2. `workflows.ts`: replace the `findCourier` proxy with

```typescript
// Lesson 6.1: the courier's app completes requestCourier from outside, so nothing on the Worker heartbeats.
// startToCloseTimeout is the only limit on an answer that never comes; COURIER_WAIT below is shorter.
const { requestCourier } = proxyActivities<typeof activities>({
  startToCloseTimeout: '1 hour',
});
```

and in `waitForCourier`, call `requestCourier(request)`.

ASK: "Why is there no `heartbeatTimeout` any more?"

STOP

SAY: Nothing on the Worker runs for this Activity after it returns, so nothing on the Worker can
heartbeat for it; unless the outside system heartbeats through a client, a Heartbeat Timeout would
time out every attempt. The Start-To-Close Timeout is the only backstop
if the outside system never answers, which is why a long one delays recovery. The 45-second
`COURIER_WAIT` from lesson 5.3 still bounds the wait.

EXPECT: `npm run typecheck` reports errors, all in the two test files, which still mention
`findCourier`. That's expected; the last step of this lesson fixes them. Tell them before they
run it, and ask them to check that every error is in a `.test.ts` file.

DO (learner): `npm run typecheck`, then restart the Worker.

STOP

## Step 3: Book and look

DO (learner):

```bash
temporal workflow start --type bookDelivery --task-queue parcel-pigeon --workflow-id delivery-order-66101 --input '{"customer":"Ada","zone":"harbor"}' --search-attribute 'DeliveryZone="harbor"'
curl -s localhost:4546/jobs
temporal workflow describe --workflow-id delivery-order-66101
```

The Worker logs `Job posted; waiting for a courier to answer` once and then nothing. The board
shows the job `open` with `"hasTaskToken": true` (the token itself is never shown). `describe`
still lists the Activity as pending: `Type requestCourier`, `State Started`, `Attempt 1`, and no
heartbeat fields.

ASK: "Is the Worker doing any work for this booking right now?"

STOP

SAY: No: the Activity function returned. The Service holds the attempt open until someone
completes it or a timeout fires; the Worker's slot is free. Nobody will answer 66101: lesson 5.3's
45-second limit will end it as Failed with `No courier accepted within 45 seconds`. Leave it; it
comes up again later.

STOP

## Step 4: The courier's app

DO (learner): copy `checkpoints/after-6-1/accept.ts` to `src/accept.ts` (in **I drive** mode, you
copy it), and read its two halves together:
it asks the board to accept (or decline) the job, which answers with the job's task token; then
it uses the token with the client's Activity completion API:

```typescript
  const taskToken = Buffer.from(job.taskToken, 'base64');
  // ...
      await client.activity.complete(taskToken, { courier });
```

(`client.activity` completes, fails, or heartbeats an Activity from outside a Worker. No Workflow
ID is needed: the token says which attempt.)

ASK: "Next you'll book 66102 and have Rosa accept it right away. What will the Worker log right
after the accept?"

STOP

DO (learner): book and accept straight away (the 45-second limit is running), then deliver:

```bash
temporal workflow start --type bookDelivery --task-queue parcel-pigeon --workflow-id delivery-order-66102 --input '{"customer":"Ben","zone":"harbor"}' --search-attribute 'DeliveryZone="harbor"'
npm run accept -- 66102 Rosa
npm run deliver -- 66102 Rosa
```

`Rosa accepted delivery-order-66102`; the Worker logs `Courier assigned (assignedCourier=Rosa)` at
once; the delivery and follow-up go as usual.

STOP

## Step 5: Accept twice, and decline

ASK: "Rosa's app glitches and sends 'accept' for 66102 again. What happens?"

STOP

DO (learner): `npm run accept -- 66102 Rosa`: `The dispatch board said no: Job
delivery-order-66102 is accepted`, and it exits with an error. The board refused before Temporal
was even asked.

ASK: "Now a courier declines. `accept.ts --decline` fails the Activity with a non-retryable
`ApplicationFailure` of type `CourierDeclined`. Predict what the booking does."

STOP

DO (learner):

```bash
temporal workflow start --type bookDelivery --task-queue parcel-pigeon --workflow-id delivery-order-66103 --input '{"customer":"Cy","zone":"harbor"}' --search-attribute 'DeliveryZone="harbor"'
npm run accept -- 66103 Rosa --decline
temporal workflow result --workflow-id delivery-order-66103
```

`Rosa declined delivery-order-66103`. The Worker logs
`WARN [delivery-order-66103] Workflow failed (error=Activity task failed)`. The result shows
`Activity task failed` with the cause `Rosa declined the job`. The history has one attempt
(`ActivityTaskStarted`, `ActivityTaskFailed`), then `TimerCanceled` (the courier wait's Timer)
and `WorkflowExecutionFailed`.

SAY: The Workflow sees an `ActivityFailure` whose cause is the courier app's `ApplicationFailure`.
Non-retryable means no second attempt. A retryable failure would retry the Activity: a new attempt
re-posts the job with a new token. (The `ActivityTaskStarted` event only appeared when the attempt
ended; while it waited, the history had just `ActivityTaskScheduled`.)

STOP

## Step 6: A cancel nobody hears (break on purpose)

ASK: "Predict: book 66104 and cancel it while it waits for a courier. What happens to the job on
the board? And what if Rosa accepts it afterward?"

STOP

DO (learner): book 66104 (as above, with its own ID), wait a few seconds, then:

```bash
npm run cancel -- 66104
curl -s localhost:4546/jobs
npm run accept -- 66104 Rosa
```

The booking is Canceled and the notice sent, but the job is still `open`, and so is 66101's,
which gave up long ago. Rosa's accept is taken
by the board (she now thinks she has a job), and then Temporal refuses: `Temporal has no Activity
waiting for this token (Not found). The booking may be finished or canceled.`

SAY: In lesson 5.2 the Activity withdrew its own job when it heard the cancel through a heartbeat.
Now nothing on the Worker is running for it, so nothing hears: not a customer's cancel (66104),
and not the 45-second limit either (66101). The Workflow must clean up itself, on both paths.

STOP

## Step 7: `withdrawJob`

DO: two edits.

1. `activities.ts`:

```typescript
// Lesson 6.1: take a job off the board when the booking no longer needs a courier. Safe to repeat.
export async function withdrawJob(request: { workflowId: string }): Promise<void> {
  const response = await fetch(`${DISPATCH_URL}/jobs/${encodeURIComponent(request.workflowId)}`, { method: 'DELETE' });
  // 404 means the job was never posted, which is fine: there's nothing to withdraw.
  if (!response.ok && response.status !== 404) {
    throw new Error(`Dispatch board returned HTTP ${response.status}`);
  }
  log.info('Job withdrawn from the dispatch board');
}
```

2. `workflows.ts`: add `withdrawJob` to the first `proxyActivities` list, and call it in a
non-cancellable scope on **both** paths that abandon a courier. In `waitForCourier`, before
throwing `NoCourier`:

```typescript
      // Nothing on the Worker hears this cancel any more (lesson 6.1), so take the job down ourselves.
      await CancellationScope.nonCancellable(() => withdrawJob({ workflowId: request.workflowId }));
```

and in `bookDelivery`'s cancellation cleanup:

```typescript
      await CancellationScope.nonCancellable(async () => {
        // Lesson 6.1: take the job off the board. Harmless if a courier already took it or it was never posted.
        await withdrawJob({ workflowId: workflowInfo().workflowId });
        await sendCancellationNotice({ workflowId: workflowInfo().workflowId, customer: request.customer });
      });
```

EXPECT: typecheck still reports errors only in the two test files, as before.

DO (learner): `npm run typecheck`, and restart the Worker.

ASK: "Book 66105, cancel it after a few seconds, then have Rosa try a late accept. What will the
Worker log after the cancel, and who refuses the late accept: the board or Temporal?"

STOP

DO (learner): book 66105 (as above), wait a few seconds, then:

```bash
npm run cancel -- 66105
npm run accept -- 66105 Rosa
```

The Worker logs `Booking canceled; telling the customer`, `Job withdrawn from the dispatch
board`, and `Cancellation notice sent`. The late accept gets `The dispatch board said no: Job
delivery-order-66105 is withdrawn`.

ASK (optional, it takes a minute): "And if nobody answers 66106 at all?" Book it and wait: at 45
seconds the Worker logs `Job withdrawn from the dispatch board`, then
`Workflow failed (error=No courier accepted within 45 seconds)`; no notice.

STOP

## Step 8: Choosing, and tokens

SAY, one beat per turn (four turns), each with a one-line check question; each message under
150 words, including your reply to their last answer:
- **Async completion or a Signal?** Async completion fits a system that does a well-defined piece
  of work and reports back, where the Workflow just awaits an Activity. A Signal fits news that
  may come at any time, or many times, from people or systems that know the Workflow's ID. Either
  way, a silent outside system is only noticed when a timeout fires.
- **One token per attempt.** A retry is a new attempt with a new token. When an attempt times
  out and is retried, the new attempt re-posts the job, the board replaces the stored token, and
  the courier's accept completes the live attempt.
- **Tokens are credentials.** Anyone with a token can complete or fail that Activity, so never log
  them, and real systems protect them (this board hides them from `GET`). (That the SDK's own
  warnings can print one is in `CHEATSHEET.md`; mention it only if asked.)
- **Two alternatives, as a pointer.** An Activity can also be addressed by Workflow ID and
  Activity ID instead of a token, and an outside system can heartbeat with
  `client.activity.heartbeat(token, details)`, which carries details to a retry and hears a
  cancel. Both are in `CHEATSHEET.md`; this app uses neither.

STOP

## Step 9: The tests

ASK: "The tests still mock `findCourier`. What will `npm test` do?"

STOP

EXPECT: nothing runs: `Exception during run: src/activities.test.ts(8,22): error TS2305: Module
'"./activities"' has no exported member 'findCourier'.`

DO (learner): `npm test`.

DO: update both test files as in `checkpoints/after-6-1/` (in **You drive** mode, copy them; two
turns, as `AGENTS.md` says). What's new: the mocks use `requestCourier` and `withdrawJob`; the `NoCourier`
test also checks that `withdrawJob` was called once; a new test makes `requestCourier` reject with
the non-retryable `CourierDeclined` failure and checks the Workflow fails with it after one
attempt; and an Activity test checks `requestCourier` posts the job with its token and ends with
`CompleteAsyncError`.

EXPECT: `[WARN] Activity failed` and `[WARN] Workflow failed` blocks mentioning
`Rosa declined the job`, and the `No courier accepted` block from lesson 5.3. All expected.

DO (learner): `npm test`: `12 passing`, `1 pending`.

STOP

## Wrap-up

Compare `app/src/` with `checkpoints/after-6-1/`.
Do this silently: mention it only if something differs, and fix that before the wrap-up
message.

Update `PROGRESS.md` (check off 6.1 with today's date).
Don't mention either in the wrap-up message.

SAY (under 80 words): an Activity can hand its result to an outside system with a task token and
`CompleteAsyncError`; the system completes or fails it through a client; and since nothing on the
Worker hears a cancel, the Workflow cleans up itself. Next, lesson 6.2: the wrap-up. Say "start
lesson 6.2".

STOP
