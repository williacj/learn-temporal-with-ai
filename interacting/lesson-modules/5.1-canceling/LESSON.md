# Lesson 5.1: Canceling a Booking

**Covers (Interacting with Workflows):** Canceling a Workflow Execution (CLI, SDK, Web UI),
cancellation as an error inside the Workflow, cleanup in a non-cancellable scope, canceling many
Workflows with a batch, canceling vs terminating
**Time:** about 15 minutes
**Starts from:** `checkpoints/after-4-2/`; dev server (with both Search Attributes), courier
service, and Worker running.
**Ends at:** `checkpoints/after-5-1/`.

## Learning goals

By the end the learner can:
- Cancel a Workflow from the CLI and from code, and handle the cancellation in the Workflow.
- Explain why cleanup after a cancel must run in `CancellationScope.nonCancellable`.
- Cancel every Workflow that matches a List Filter, and say when terminate is the right tool.

---

## Step 0: State check (instructor)

Compare `app/src/` with `checkpoints/after-4-2/`. Check for running bookings and offer to
terminate them, as `AGENTS.md` describes. Run `temporal operator search-attribute list`; recreate
`DeliveryZone` or `DeliveryStage` if missing (`temporal operator search-attribute create --name
<name> --type Keyword`) and remind them of the dev server command in `PROGRESS.md`.

## Step 1: The request

SAY: Customers want to cancel, and when they do, they should get a "your booking was canceled"
message. Operations want more: when the harbor closes for a storm, cancel every waiting harbor
booking at once.

ASK: "From 102 (or lesson 1.1's catch-up): what's the difference between canceling and
terminating a Workflow?"

STOP

SAY: Confirm: cancel is a request the Workflow's code hears and can react to; terminate closes it
without running any more of its code. Now how the code hears it: a cancel request arrives as a
`CancelledFailure` thrown at whatever the Workflow is awaiting (a Timer, an Activity, a
`condition`). In TypeScript every Workflow runs in a **Cancellation Scope**, a root scope that the
cancel request cancels; scopes can nest inside it, as this lesson will need.

ASK: "A booking waiting for delivery is canceled. Where in the code does it find out?"

STOP

(At `await condition(...)`: the `CancelledFailure` is thrown there.)

## Step 2: A cancellation notice, first try

DO: four edits.

1. `shared.ts`: add `'canceled'` to `Stage`, and:

```typescript
// Lesson 5.1: who to tell that their booking was canceled.
export interface CancellationNoticeRequest {
  workflowId: string;
  customer: string;
}
```

2. `activities.ts` (import the new type):

```typescript
// Lesson 5.1: tell the customer their booking was canceled. Like sendFollowUp, safe to repeat.
export async function sendCancellationNotice(request: CancellationNoticeRequest): Promise<string> {
  await mkdir('outbox', { recursive: true });
  const path = `outbox/${request.workflowId}-canceled.txt`;
  await writeFile(path, `To: ${request.customer}\nYour Parcel Pigeon booking ${request.workflowId} was canceled.\n`);
  log.info('Cancellation notice sent', { path });
  return path;
}
```

3. `workflows.ts`: import `isCancellation`; add `sendCancellationNotice` to the first
`proxyActivities` list. Then wrap everything from `setStage('out-for-delivery')` to the `return`
in a `try`, and add this `catch`, the simple version first (no scope yet):

```typescript
  } catch (err) {
    if (isCancellation(err)) {
      setStage('canceled');
      log.info('Booking canceled; telling the customer');
      await sendCancellationNotice({ workflowId: workflowInfo().workflowId, customer: request.customer });
    }
    throw err; // let the booking end as Canceled
  }
```

4. Copy `checkpoints/after-5-1/cancel.ts` to `src/cancel.ts`: the website's "Cancel my booking"
button. Its core is `client.workflow.getHandle(id)` and `await handle.cancel()`.

DO (learner): `npm run typecheck`, then restart the Worker.

STOP

## Step 3: Does the notice go out? (break on purpose, REQUIRED)

ASK: "Predict: you book 65101 and cancel it while it waits for delivery. Does the customer get the
notice?"

STOP

DO (learner): book 65101, wait until the Worker logs `Receipt written; waiting for delivery`
(the `try` only starts there; a cancel during the quote or receipt skips the `catch`), then cancel:

```bash
temporal workflow start --type bookDelivery --task-queue parcel-pigeon --workflow-id delivery-order-65101 --input '{"customer":"Ada","zone":"harbor"}' --search-attribute 'DeliveryZone="harbor"'
```

```bash
temporal workflow cancel --workflow-id delivery-order-65101
```

`Canceled workflow`. The Worker logs `Booking canceled; telling the customer`, and then nothing:
no `Cancellation notice sent`, and no file in `outbox/`. `temporal workflow show` ends with
`WorkflowExecutionCancelRequested`, a Workflow Task, `UpsertWorkflowSearchAttributes` (the stage),
and `WorkflowExecutionCanceled`: no `ActivityTaskScheduled` at all.

ASK: "The `catch` ran: the log line proves it. So why was the Activity never even scheduled?"

STOP

SAY: The code was still running inside the root scope, and that scope is canceled. Anything new
started in a canceled scope is canceled at once, so the notice Activity was canceled before it
was ever scheduled, and the error ended the Workflow as Canceled.

## Step 4: A scope that can't be canceled

SAY: The fix is a nested scope: `CancellationScope.nonCancellable(fn)` runs `fn` in a child scope
that ignores its parent's cancellation.

DO: in `workflows.ts`, import `CancellationScope`, and in the `catch`, replace the line
`await sendCancellationNotice({ workflowId: workflowInfo().workflowId, customer: request.customer });`
with these lines (the `setStage` and `log.info` lines above it stay):

```typescript
      // The booking's scope is canceled, so run the notice in a scope that can't be canceled.
      await CancellationScope.nonCancellable(() =>
        sendCancellationNotice({ workflowId: workflowInfo().workflowId, customer: request.customer }),
      );
```

DO (learner): `npm run typecheck`, and restart the Worker.

ASK: "With the scope in place, book 65102 for Ben and cancel it from code. Will Ben get his
notice?"

STOP

DO (learner): book it, wait for `Receipt written; waiting for delivery`, then cancel from code:

```bash
temporal workflow start --type bookDelivery --task-queue parcel-pigeon --workflow-id delivery-order-65102 --input '{"customer":"Ben","zone":"harbor"}' --search-attribute 'DeliveryZone="harbor"'
```

```bash
npm run cancel -- 65102
```

`Asked delivery-order-65102 to cancel`. The Worker logs `Booking canceled; telling the customer`
and `Cancellation notice sent (path=outbox/delivery-order-65102-canceled.txt)`, which says
`Your Parcel Pigeon booking delivery-order-65102 was canceled.` The history now has the
Activity (scheduled, started, completed) before `WorkflowExecutionCanceled`.

STOP

## Step 5: The harbor closes

SAY: Operations' request. The CLI can cancel every Workflow matching a List Filter, as a batch
job run by the Temporal Service.

DO (learner): four bookings, three harbor and one uplands:

```bash
temporal workflow start --type bookDelivery --task-queue parcel-pigeon --workflow-id delivery-order-65103 --input '{"customer":"Cy","zone":"harbor"}' --search-attribute 'DeliveryZone="harbor"'
temporal workflow start --type bookDelivery --task-queue parcel-pigeon --workflow-id delivery-order-65104 --input '{"customer":"Di","zone":"harbor"}' --search-attribute 'DeliveryZone="harbor"'
temporal workflow start --type bookDelivery --task-queue parcel-pigeon --workflow-id delivery-order-65105 --input '{"customer":"Ed","zone":"harbor"}' --search-attribute 'DeliveryZone="harbor"'
temporal workflow start --type bookDelivery --task-queue parcel-pigeon --workflow-id delivery-order-65106 --input '{"customer":"Flo","zone":"uplands"}' --search-attribute 'DeliveryZone="uplands"'
```

(Each should log `Receipt written; waiting for delivery` before the cancel; by the time they've
answered the question below, they will have.)

ASK: "You'll cancel with the filter `DeliveryZone = "harbor" AND ExecutionStatus = "Running"`.
How many bookings will it hit, how many notices will appear, and what happens to 65106?"

STOP

DO (learner):

```bash
temporal workflow cancel --query 'DeliveryZone = "harbor" AND ExecutionStatus = "Running"' --reason "harbor closed" --yes
npm run find -- 'WorkflowId STARTS_WITH "delivery-order-651"'
```

The cancel prints the confirmation (`Start batch against workflows matching query ...? y/N yes`)
and `Started batch for job ID: ...`, and returns at once. Within a second or so, three new notices
are in `outbox/`; `find` shows 65103 to 65105 `CANCELLED ... stage=canceled` and 65106 still
`RUNNING`. (The SDK spells it `CANCELLED`; the CLI says `Canceled`.)

SAY: `temporal batch list` shows the job, and `temporal batch describe --job-id <ID>` shows
`CompletedCount 3/3`. The `--reason` doesn't show up in the bookings' own histories: their
cancel-request events don't carry it. `temporal workflow terminate` and `temporal workflow signal`
take `--query` the same way (the lessons that change `bookDelivery` start with the terminate one).

DO: 65106 is done with; terminate it:
`temporal workflow terminate --workflow-id delivery-order-65106 --reason "done with it"`.

STOP

## Step 6: `isCancellation`, not `instanceof`

SAY: Why `isCancellation(err)` rather than `err instanceof CancelledFailure`: when the cancel hits
while the Workflow awaits an Activity or a child Workflow, the error it gets is an
`ActivityFailure` (or child failure) *wrapping* the `CancelledFailure`. `isCancellation` sees
through the wrapping. Lesson 5.2 relies on that.

ASK: "What would `bookDelivery` do if a customer canceled during the follow-up's 30-second Timer?"

STOP

(The same: the `sleep` is inside the `try`, so the `catch` sends the notice and the booking ends
Canceled.)

## Step 7: Terminate, once more

SAY: Terminate runs no Workflow code, so no cleanup: no notice, no stage update. An Activity that
is running when its Workflow is terminated isn't told directly; it finds out at its next heartbeat
or when it tries to report its result (lesson 5.2 is about heartbeats). The Temporal Service
also closes executions without running their code: one that runs past its Workflow Execution
Timeout ends as Timed Out, and one that grows past the history limits is terminated. Use cancel
for business reasons; keep terminate for Workflows that can't respond.

ASK: "A booking is stuck on a bug, and its `catch` can't run. Cancel or terminate?"

STOP

(Terminate: a cancel would wait on code that can't respond.)

## Step 8: In the Web UI

DO (learner): book one more (`delivery-order-65107`, as above), wait for `Receipt written; waiting
for delivery`, open http://localhost:8233, find it, and use **Request Cancellation** from its
menu. Check `outbox/` for the notice.

NO BROWSER: `npm run cancel -- 65107` does the same.

STOP

## Step 9: The test

ASK: "Will the tests still pass?"

STOP

DO (learner): `npm test`: `8 passing`, `1 pending` (nothing in them cancels).

DO: add the cancel test from `checkpoints/after-5-1/workflows.test.ts` (in **You drive** mode,
copy the file; two turns, as `AGENTS.md` says). What's new: it starts a booking, waits (with `queryUntil`)
until it's `out-for-delivery`, cancels it, and asserts the result is a `WorkflowFailedError`
caused by a `CancelledFailure`, that `sendCancellationNotice` was called once with the booking's
ID and customer, and that `sendFollowUp` wasn't.

DO (learner): `npm test`: `9 passing`, `1 pending`.

SAY: Without `nonCancellable`, this test fails, so it guards against the 65101 mistake.

STOP

## Wrap-up

Compare `app/src/` with `checkpoints/after-5-1/`.
Do this silently: mention it only if something differs, and fix that before the wrap-up
message.

Update `PROGRESS.md` (check off 5.1 with today's date).
Don't mention either in the wrap-up message.

SAY (under 80 words): a cancel arrives as an error at the current `await`; cleanup must run in a
non-cancellable scope or it's canceled too; a batch cancels everything a List Filter matches.
Next, lesson 5.2: bookings wait for a courier on the dispatch board, and heartbeats let a long
Activity hear a cancel. Say "start lesson 5.2".

STOP
