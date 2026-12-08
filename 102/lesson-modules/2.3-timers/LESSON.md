# Lesson 2.3: Durable Timers

**Covers (Temporal 102):** Timers in Workflows, running more than one Worker, what happens when a
Worker stops mid-Workflow (hands-on exercise 1), canceling vs terminating
**Time:** about 15 minutes
**Starts from:** `checkpoints/after-2-2/`; dev server, courier service, and Worker running.
**Ends at:** `checkpoints/after-2-3/`.

## Learning goals

By the end the learner can:
- Make a Workflow wait with `sleep`, and say where the wait is kept.
- Run two Workers on one Task Queue and explain how work moves between them.
- Show that a Workflow's progress survives the Worker running it going away.
- Tell cancel from terminate by what the Workflow code gets to do.

---

## Step 0: State check (instructor)

Compare `app/src/` with `checkpoints/after-2-2/`.

## Step 1: The request

SAY: Marketing wants to ask each customer how it went, a while after booking. In real life that
wait would be a day; in this course it's 30 seconds, so they can watch it.

ASK: "If you wrote this without Temporal, how would you make a program do something a day later,
reliably, even if servers restart in between?"

STOP

SAY: Usually a scheduled job, a database table of "things due," and code to poll it. In a
Workflow it's one line: `await sleep('1 day')`. That starts a **Timer**, which is kept by the
Temporal Service, not by the Worker's memory. No Worker needs to be running while it waits.

## Step 2: Add the follow-up

DO: three edits.

1. `shared.ts`: add at the end of the file:

```typescript
export interface FollowUpRequest {
  workflowId: string;
  customer: string;
}
```

2. `activities.ts`: a new Activity at the end of the file (and add `FollowUpRequest` to the type
   import):

```typescript
// Stands in for sending an email. Writing a file named after the Workflow ID keeps it safe to repeat.
export async function sendFollowUp(request: FollowUpRequest): Promise<string> {
  await mkdir('outbox', { recursive: true });
  const path = `outbox/${request.workflowId}.txt`;
  await writeFile(path, `To: ${request.customer}\nHow did Parcel Pigeon do? Reply with a score from 1 to 5.\n`);
  log.info('Follow-up sent', { path });
  return path;
}
```

3. `workflows.ts`: import `sleep` from `@temporalio/workflow`, add `sendFollowUp` to the
`proxyActivities` list, and add this constant below the `proxyActivities(...)` call:

```typescript
// How long after a booking to ask the customer how it went.
const FOLLOW_UP_DELAY = '30 seconds';
```

Then, at the end of `bookDelivery`, replace the last two lines,
`log.info('Booking complete', { receiptPath });` and `return { confirmation, receiptPath };`, with:

```typescript
  log.info('Receipt written; waiting before the follow-up', { receiptPath, delay: FOLLOW_UP_DELAY });
  await sleep(FOLLOW_UP_DELAY);
  await sendFollowUp({ workflowId: workflowInfo().workflowId, customer: request.customer });
  log.info('Booking complete');
  return { confirmation, receiptPath };
```

DO (learner): `npm run typecheck`, then restart the Worker.

STOP

## Step 3: Watch it wait

ASK: "Predict: when you book now, how long until the client prints the result, and when does the
receipt file appear compared with the follow-up file?"

STOP

DO (learner): `npm run client -- Ada harbor 2001`, and while it waits, run
`temporal workflow show --workflow-id delivery-order-2001`.

The receipt appears at once; the client waits about 30 seconds; then `outbox/delivery-order-2001.txt`
appears and the client prints the result. The history, mid-wait, ends with `TimerStarted`; after,
it has `TimerFired` followed by the `sendFollowUp` Activity.

## Step 4: A second Worker

SAY: So far one Worker has done everything. In production you'd run several for capacity and so
that losing one doesn't stop the work. All Workers polling `parcel-pigeon` share its tasks.

DO (learner): open another terminal in `app/` and run `npm run worker` there too. Now two Workers
are running the same code.

SAY: This is exercise 1 of the course. One Worker will go away while a booking it started is
waiting on its Timer.

ASK: "You'll book, see which Worker logs `Booking started`, and press Ctrl+C in *that* Worker's
terminal during the 30-second wait. Predict: does the booking finish? If so, which Worker sends
the follow-up, and what will that Worker print?"

STOP

## Step 5: Stop the busy Worker (REQUIRED)

DO (learner): `npm run client -- Grace midtown 2002`. Check which Worker terminal logged
`Booking started` for `delivery-order-2002`, and press Ctrl+C there within the 30 seconds.

When the Timer fires, the other Worker picks the booking up: the client prints the result and the
follow-up file appears. Have them look at what the surviving Worker printed for `2002`.

ASK: "Which log lines did the surviving Worker print for this booking? Why not 'Booking started'?"

STOP

SAY: It printed only `Follow-up sent` and `Booking complete`. To continue the booking it had never
seen, it replayed `bookDelivery` from the top using the Event History: the quote and receipt
results came from the history, not new calls, and the Workflow logger stayed quiet during the
replayed part (the promise from lesson 2.2). Then it ran the new part for real.

DO (learner): confirm in the history which Worker did what:

```bash
temporal workflow show --workflow-id delivery-order-2002 --detailed
```

Each `ActivityTaskStarted` and `WorkflowTaskStarted` has an `identity`, the Worker's
`<process ID>@<hostname>`. The `WorkflowTaskStarted` events before the Timer show the stopped
Worker's process ID; those after `TimerFired`, the survivor's. (Activity Tasks can go to either
Worker, so their identities may be mixed. In the Web UI: open the Workflow and click the events.)

ASK: "Which process ID is on the `WorkflowTaskStarted` events after `TimerFired`?"

STOP

SAY: Ctrl+C asks a Worker to shut down cleanly. It also works when a Worker dies without warning,
for example `kill -9` on its process ID: the other Worker took over just as quickly in testing.

DO (learner): restart the Worker they stopped, so two are running again.

STOP

## Step 6: Cancel vs terminate

SAY: Lesson 1.2 said cancel asks the Workflow to wrap up and terminate pulls the plug. Now
there's a Workflow that waits, so they can see the difference.

ASK: "You'll start two bookings, then, within their 30-second wait, cancel one (2003) and terminate
the other (2004). Predict each one's final status, and whether either sends a follow-up."

STOP

DO (learner): run all of these in one go, so the 30 seconds don't run out (CLI starts, so no
client is waiting on them):

```bash
temporal workflow start --type bookDelivery --task-queue parcel-pigeon --workflow-id delivery-order-2003 --input '{"customer":"Kim","zone":"harbor"}'
temporal workflow start --type bookDelivery --task-queue parcel-pigeon --workflow-id delivery-order-2004 --input '{"customer":"Kim","zone":"harbor"}'
temporal workflow cancel --workflow-id delivery-order-2003
temporal workflow terminate --workflow-id delivery-order-2004 --reason "Customer called to cancel"
temporal workflow list
temporal workflow show --workflow-id delivery-order-2003
```

2003 is **Canceled**, 2004 **Terminated**; neither sent a follow-up (check `outbox/`). The end of
2003's history: `WorkflowExecutionCancelRequested`, then a Workflow Task, `TimerCanceled`, and
`WorkflowExecutionCanceled`.

ASK: "How did that compare with your prediction?"

STOP

SAY: Cancel was delivered *to the Workflow code*: a Worker ran it, the `sleep` was interrupted, and
had `bookDelivery` caught that it could have cleaned up (say, emailed "your booking was
canceled"). In TypeScript such a cleanup step has to run inside `CancellationScope.nonCancellable`,
because anything new started in the canceled Workflow is canceled too. Terminate never involved a
Worker: the Service just closed it. Prefer cancel; keep terminate for Workflows that can't
respond, like one stuck on a bug.

STOP

## Wrap-up

Compare `app/src/` with `checkpoints/after-2-3/`. Both Workers can stay running; later lessons say
when to restart them.

Update `PROGRESS.md` (check off 2.3 with today's date).

SAY (under 80 words): `sleep` makes a Timer the Service keeps, so a wait survives any Worker;
any Worker on the Task Queue can continue a Workflow by replaying it; cancel lets the code react,
terminate doesn't. Next, Part 3: lesson 3.1 looks closely at the Event History that made the
handoff work. Say "start lesson 3.1".

STOP
