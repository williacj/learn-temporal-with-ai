# Lesson 2.1: Signals: A Delivery You Can Mark Done

**Covers (Interacting with Workflows):** What Signals are, defining and handling them, sending
them from the CLI and from a client, Signals in the Event History, a hands-on exercise sending a
Signal from client code
**Time:** about 15 minutes
**Starts from:** `app/src/` as shipped (102's finished app); dev server, courier service, and
Worker running.
**Ends at:** `checkpoints/after-2-1/`.

## Learning goals

By the end the learner can:
- Say what a Signal is and when to use one.
- Define a Signal, handle it in a Workflow, and wait for it with `condition`.
- Send a Signal from the CLI and from a client, and find it in the Event History.

---

## Step 0: State check (instructor)

Compare `app/src/` with the shipped app (`checkpoints/` has no "before" copy; `app/src/` should
have no `messages.ts` yet). Check for running bookings
(`temporal workflow list --query 'WorkflowType = "bookDelivery" AND ExecutionStatus = "Running"'`);
if there are any, offer to terminate them as `AGENTS.md` describes.

## Step 1: The request

SAY: Couriers are unhappy: the "how did we do?" message goes out 30 seconds after booking, long
before the parcel arrives. They want a "Delivered" button that tells the booking the parcel has
been handed over, and the follow-up should wait for it.

ASK: "The booking is already running when the courier presses the button. How could the courier's
app get that news into a running Workflow?"

STOP

SAY: Take their idea seriously, then name the tool: a **Signal** is a message sent to a running
Workflow Execution. It's asynchronous and one-way: the sender gets no answer back, only
confirmation that the Temporal Service recorded it. It can carry data, and it's how you change a
Workflow's state from outside. The Workflow decides what to do with it.

ASK: "When the courier's app sends a Signal, what does it get back?"

STOP

(Only confirmation that the Temporal Service recorded it; no answer from the Workflow.)

## Step 2a: Define the Signal

SAY: Three pieces: a **definition** (name and payload type), shared by sender and receiver; a
**handler** in the Workflow that runs when the Signal arrives; and a way for the main code to
**wait** for it. The definition comes first, in two edits.

1. `shared.ts`: add, and add `deliveredBy: string;` to `BookingResult`:

```typescript
// Sent with the parcelDelivered Signal (lesson 2.1).
export interface DeliveryReport {
  courier: string;
}
```

2. A new file `src/messages.ts`:

```typescript
// The messages a running booking understands. Defined once, so the Workflow, the client scripts,
// and the tests all use the same names and types.
import { defineSignal } from '@temporalio/workflow';
import type { DeliveryReport } from './shared';

// Signal: the courier handed the parcel over (lesson 2.1).
export const parcelDeliveredSignal = defineSignal<[DeliveryReport]>('parcelDelivered');
```

SAY: `defineSignal` only creates a name with a type; `messages.ts` is safe for both the Workflow
and client code to import.

ASK: "Tell me when both edits are in."

STOP

## Step 2b: Handle it and wait for it

3. `workflows.ts`: import `condition` and `setHandler` from `@temporalio/workflow`, import
`parcelDeliveredSignal` from `./messages` and `DeliveryReport` (as a type) from `./shared`. At the
very top of `bookDelivery`:

```typescript
  // Handlers first, before the first await, so no message arrives before its handler (lesson 2.2).
  let delivery: DeliveryReport | undefined;
  setHandler(parcelDeliveredSignal, (report) => {
    delivery = report;
  });
```

Then replace the "Receipt written" log line with:

```typescript
  log.info('Receipt written; waiting for delivery', { receiptPath });
  // Wait, for as long as it takes, until the parcelDelivered Signal's handler has set `delivery`.
  await condition(() => delivery !== undefined);
  const deliveredBy = delivery!.courier;
  log.info('Delivered; waiting before the follow-up', { deliveredBy, delay: FOLLOW_UP_DELAY });
```

and return `{ confirmation, receiptPath, deliveredBy }`.

SAY: The handler just records the news; `condition` is a durable wait that resumes when its
function returns true, re-checked after each Signal. If TypeScript is new to them: `delivery!`
tells the compiler "this isn't undefined here", which `condition` guarantees. (Don't predict
type errors in other files: once this edit is in, `npm run typecheck` is clean.)

ASK: "Tell me when it's in, and I'll read the file."

STOP

## Step 2c: The client, then restart

4. `client.ts`: after `Started Workflow`, print
`'Waiting for the result. The booking waits for a parcelDelivered Signal: send one from another terminal.'`,
and after the receipt line print `` `Delivered by: ${result.deliveredBy}` ``.

DO (learner): `npm run typecheck`, then restart the Worker.

STOP

## Step 3: Book and wait

ASK: "Predict: you run `npm run client -- Ada harbor 62101`. What will the client print, and when
will it finish?"

STOP

DO (learner): run it.

```bash
npm run client -- Ada harbor 62101
```

It prints `Started Workflow delivery-order-62101` and the waiting line, then nothing: the Worker
logs `Receipt written; waiting for delivery` and the booking waits as long as it takes. Leave this
terminal waiting.

## Step 4: Send the Signal from the CLI

DO (learner): in **a second terminal**:

```bash
temporal workflow signal --workflow-id delivery-order-62101 --name parcelDelivered --input '{"courier":"Rosa"}'
```

It prints `Signal workflow succeeded` at once. The Worker logs
`Delivered; waiting before the follow-up (deliveredBy=Rosa delay=30 seconds)` right away; 30
seconds later the follow-up is sent and the first terminal prints the result, the receipt, and
`Delivered by: Rosa`.

ASK: "The CLI said 'succeeded' before the Workflow had done anything with it. What do you think
'succeeded' means there?"

STOP

SAY: It means the Temporal Service accepted and recorded the Signal, not that the Workflow has
handled it. That's what "asynchronous" means here.

## Step 5: The Signal in the history

DO (learner):

```bash
temporal workflow show --workflow-id delivery-order-62101
```

After the receipt's Activity and a Workflow Task, there's `WorkflowExecutionSignaled`, then a new
Workflow Task (scheduled, started, completed), then `TimerStarted`. With `--detailed`, the
Signal event shows `signalName: parcelDelivered`, the input (`courier: Rosa`), and an `identity`
starting `temporal-cli:`.

ASK: "Why does the Signal need its own event in the history, rather than just being handed to the
Worker?"

STOP

SAY: So replay works: a Worker that replays this booking later must see the Signal at the same
point, or it would wait forever. The Signal is recorded before any code sees it; a Workflow Task
then delivers it to the handler.

STOP

## Step 6: Send it from code (the course's exercise)

SAY: The courier's real app won't shell out to the CLI. It uses the client's handle:
`client.workflow.getHandle(id)` names a Workflow (without any network call), and
`handle.signal(definition, payload)` sends the Signal.

DO: create `src/deliver.ts` (in **You drive** mode, offer a hint first: copy the connection lines
from `client.ts`). The finished file is `checkpoints/after-2-1/deliver.ts`; its core is:

```typescript
  const client = new Client({ connection, namespace: TEMPORAL_NAMESPACE, identity: 'parcel-pigeon-courier-app' });
  const handle = client.workflow.getHandle(`delivery-order-${orderNumber}`);
  await handle.signal(parcelDeliveredSignal, { courier });
  console.log(`Sent parcelDelivered (courier ${courier}) to ${handle.workflowId}`);
```

with `const [orderNumber, courier] = process.argv.slice(2);` and a usage error if either is
missing.

STOP

Read the file. Then:

ASK: "Next you'll start 62102 from the CLI and run `npm run deliver -- 62102 Rosa` right away.
Predict: what does `deliver` print, and when does 62102 finish?"

STOP

DO (learner): start a booking from the CLI (so nothing blocks), then deliver it:

```bash
temporal workflow start --type bookDelivery --task-queue parcel-pigeon --workflow-id delivery-order-62102 --input '{"customer":"Ben","zone":"midtown"}'
npm run deliver -- 62102 Rosa
```

`Sent parcelDelivered (courier Rosa) to delivery-order-62102`; the booking completes 30 seconds
later (`temporal workflow list` shows `Completed`).

STOP

## Step 7: Too late, and nobody there

ASK: "Predict two things. What happens if the courier presses 'Delivered' again on 62102, now
that it's completed? And on 62199, which was never booked?"

STOP

EXPECT: both print an error with a stack trace and exit with an error; that's the point.

DO (learner):

```bash
npm run deliver -- 62102 Rosa
npm run deliver -- 62199 Rosa
```

The first fails with `WorkflowNotFoundError: workflow execution already completed`; the second
with `WorkflowNotFoundError: workflow not found for ID: delivery-order-62199`. (The CLI says the
same for the first: `failed signalling workflow: workflow execution already completed`.)

SAY: `getHandle` didn't fail for 62199: it never checks. The `signal` call is what reaches the
Temporal Service, and a Signal can only go to a Workflow Execution that's still running.

STOP

## Step 8: The test

ASK: "The Workflow test from 102 starts a booking and waits for its result. Will `npm test` still
pass?"

STOP

EXPECT (say only this before the run; don't describe the failure): a test will fail, and that's
the point; note how long the run takes. Also: every test run in this course prints one yellow
`WARN` from the test server about `Temporal Server 1.16.0 or newer` and heartbeat details. It's
harmless.

DO (learner): `npm test` (the courier service must be running).

STOP

Check, after the run: the Workflow test fails with `WorkflowFailedError: Workflow execution timed
out`, and the summary is `5 passing`, `1 pending`, `1 failing`, in about 2 seconds.

ASK: "The booking in that test waits for a Signal that never comes. So why did the run fail in a
couple of seconds instead of hanging?"

STOP

SAY (confirm or correct, briefly): nobody sends the Signal, so the time-skipping test server,
seeing nothing else going on, keeps skipping time forward until the test's Workflow times out.
The fix: the test plays the courier. Go straight on to the test update below in the same message
(its first turn).

DO: update `workflows.test.ts` as in `checkpoints/after-2-1/workflows.test.ts` (in **You drive**
mode, copy it; test updates take two turns, as `AGENTS.md` says). What's new: the test uses
`worker.runUntil(async () => ...)` to start the booking, sends
`await handle.signal(parcelDeliveredSignal, { courier: 'Rosa' })`, returns `handle.result()`, and
asserts `deliveredBy` is `'Rosa'`.

DO (learner): `npm test`: `6 passing`, `1 pending`.

STOP

## Wrap-up

Compare `app/src/` with `checkpoints/after-2-1/`.
Do this silently: mention it only if something differs, and fix that before the wrap-up
message.

Update `PROGRESS.md` (check off 2.1 with today's date).
Don't mention either in the wrap-up message.

SAY (under 80 words): a Signal is a one-way message to a running Workflow, recorded in its history
before the code sees it; a handler records it and `condition` waits for it. Next, lesson 2.2:
customers change their instructions mid-booking, and a courier app with a typo. Say "start lesson
2.2".

STOP
