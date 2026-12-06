# Lesson 2.4: Bookings That Report Back

**Covers (Interacting with Workflows):** Sending a Signal from one Workflow to another, how it
appears in both histories (hands-on exercise: Signals from Workflows), a Signal to a Workflow that
doesn't exist
**Time:** about 20 minutes
**Starts from:** `checkpoints/after-2-3/`; dev server, courier service, and Worker running;
`account-harbor-bakery` running with two charges ($19.50).
**Ends at:** `checkpoints/after-2-4/`.

## Learning goals

By the end the learner can:
- Signal another Workflow from Workflow code with `getExternalWorkflowHandle`.
- Find the Signal in the sender's and the receiver's histories.
- Decide what a Workflow should do when the receiver isn't there.

---

## Step 0: State check (instructor)

Compare `app/src/` with `checkpoints/after-2-3/`. Check for running bookings and offer to
terminate them, as `AGENTS.md` describes (this lesson changes `bookDelivery`). Then check the tab:

```bash
temporal workflow list --query 'WorkflowId = "account-harbor-bakery"'
```

If it isn't running (for example, the dev server restarted), re-open it with the same two
charges: `npm run charge -- harbor-bakery 62301 8.00 62302 11.50`. Step 3's totals and its
"third charge" assume exactly two charges in the tab's current run; if the learner added more,
check the Worker log for the actual total and adjust what you say.

## Step 1: The request

SAY: Finance, part two: when an account customer's parcel is delivered, the booking itself should
put the charge on the account's tab. A booking for Harbor Bakery carries `account: "harbor-bakery"`.

ASK: "The booking is a Workflow. To signal the tab, could it create a Temporal Client, the way
`charge.ts` does? Why or why not?"

STOP

SAY: No: Workflow code must be deterministic and can't make network calls; a client call from
inside a Workflow would run again on every replay. Instead the Workflow asks for an **external
Workflow handle** by ID, and its `signal()` becomes a Command: the Temporal Service delivers the
Signal and records the outcome in the booking's history, so replay reads it from there.

ASK: "So when this booking is replayed later, does it send the Signal to the tab a second time?"

STOP

(No: replay finds the Signal's outcome in the history and doesn't issue it again.)

## Step 2: Write it

DO: two edits.

1. `shared.ts`: add to `DeliveryRequest`

```typescript
  // Added in lesson 2.4: a business account (such as harbor-bakery) whose tab this delivery goes on.
  account?: string;
```

and to `BookingResult`

```typescript
  // For account bookings only: whether the charge reached the account's tab (lesson 2.4).
  billing?: 'recorded' | 'not recorded';
```

2. `workflows.ts`: import `getExternalWorkflowHandle`. After `const deliveredBy = ...`, add the
simple version first (no error handling):

```typescript
  let billing: BookingResult['billing'];
  if (request.account) {
    // Put this delivery on the account's tab: a Signal from one Workflow to another (lesson 2.4).
    const tab = getExternalWorkflowHandle(`account-${request.account}`);
    await tab.signal(addChargeSignal, { orderNumber: workflowInfo().workflowId, price: quote.price });
    billing = 'recorded';
    log.info('Charge sent to the account tab', { account: request.account, price: quote.price });
  }
```

and return `billing` in the result.

DO (learner): `npm run typecheck`, then restart the Worker.

STOP

## Step 3: Watch both histories

ASK: "You'll book for Harbor Bakery and deliver it. Predict which new events appear in the
booking's history, and which in the tab's. Also: this is the tab's third charge. What else will
the tab do right after it?"

STOP

DO (learner):

```bash
temporal workflow start --type bookDelivery --task-queue parcel-pigeon --workflow-id delivery-order-62401 --input '{"customer":"Harbor Bakery","zone":"harbor","account":"harbor-bakery"}'
npm run deliver -- 62401 Rosa
```

The Worker logs `Charge sent to the account tab (account=harbor-bakery price=$8.00)` and
`[account-harbor-bakery] Charge added (orderNumber=delivery-order-62401 price=$8.00 total=$27.50)`,
then the tab continues as new (its third charge in this run).

Don't read anything into the order of the booking's and the tab's log lines: they are two
Workflows, and the order differs from run to run. The histories are the record.

DO (learner): the sender's history:

```bash
temporal workflow show --workflow-id delivery-order-62401
```

After `WorkflowExecutionSignaled` (the delivery) and a Workflow Task:
`SignalExternalWorkflowExecutionInitiated`, then `ExternalWorkflowExecutionSignaled`, then a
Workflow Task and the follow-up's `TimerStarted`.

DO (learner): the receiver's. Because the tab continued as new right after this charge, the
Signal is in the **earlier** run:

```bash
temporal workflow list --query 'WorkflowId = "account-harbor-bakery" AND ExecutionStatus = "ContinuedAsNew"' --output json
```

It prints one run here (more if the tab got extra charges; then take the first listed, the most
recent). The learner copies the `runId` under `execution`, then:

```bash
temporal workflow show --workflow-id account-harbor-bakery --run-id <that runId> --detailed
```

EXPECT: as in lesson 2.3, `show --run-id` also prints the following run's events afterward,
numbered from 1 again. The Signal is near the end of the first block.

Near the end: a `WorkflowExecutionSignaled` with `signalName: addCharge`,
`externalWorkflowExecution.workflowId: delivery-order-62401`, and `identity: history-service`.

ASK: "What does `identity: history-service` and the `externalWorkflowExecution` field tell you
about who sent this Signal?"

STOP

SAY: No client sent it: the Temporal Service delivered it on behalf of the booking, and the event
names the booking that asked.

## Step 4: An account with no tab (break on purpose)

SAY: Uplands Florist has just signed up. Nobody has opened their tab yet.

ASK: "Predict: a booking for account `uplands-florist` is delivered. What happens to the Signal,
and to the booking?"

STOP

DO (learner):

```bash
temporal workflow start --type bookDelivery --task-queue parcel-pigeon --workflow-id delivery-order-62402 --input '{"customer":"Uplands Florist","zone":"uplands","account":"uplands-florist"}'
npm run deliver -- 62402 Sam
```

Within a few seconds, the Worker logs
`WARN [delivery-order-62402] Workflow failed (error=Unable to signal external workflow because it was not found)`.
`temporal workflow list` shows 62402 `Failed`; no follow-up was sent. Its history has
`SignalExternalWorkflowExecutionInitiated`, then `SignalExternalWorkflowExecutionFailed`, then
(after one more Workflow Task) `WorkflowExecutionFailed`.

SAY: The signal failed, the error escaped `bookDelivery`, and the whole booking failed, after
the parcel had been delivered.

ASK: "What should a delivered booking do when billing can't be recorded? Choose: fail, retry
forever, or finish and flag it. And how could finance avoid the missing tab in the first place?"

STOP

## Step 5: Fix it

SAY: Settle it with their answer. This course's choice: finish the booking, log an error, and
record `billing: 'not recorded'` in the result (the parcel was delivered; billing is finance's
problem). And open tabs ahead of time with `npm run charge`, which uses Signal-With-Start.

DO: in `workflows.ts`, wrap the signal: inside `if (request.account)`, replace the three lines from
`await tab.signal(addChargeSignal, ...` through the `log.info('Charge sent to the account tab', ...);`
line with the lines below (the `const tab = ...` line above them and the `if` stay):

```typescript
    try {
      await tab.signal(addChargeSignal, { orderNumber: workflowInfo().workflowId, price: quote.price });
      billing = 'recorded';
      log.info('Charge sent to the account tab', { account: request.account, price: quote.price });
    } catch (err) {
      // The parcel was delivered; a missing tab is finance's problem, not a reason to fail the booking.
      billing = 'not recorded';
      log.error('Could not charge the account tab', { account: request.account, error: err });
    }
```

DO (learner): `npm run typecheck`, and restart the Worker.

ASK: "Book and deliver another Uplands Florist parcel. What will the Worker log now, and what will
the result's `billing` say?"

STOP

DO (learner):

```bash
temporal workflow start --type bookDelivery --task-queue parcel-pigeon --workflow-id delivery-order-62403 --input '{"customer":"Uplands Florist","zone":"uplands","account":"uplands-florist"}'
npm run deliver -- 62403 Sam
```

The Worker logs
`ERROR [delivery-order-62403] Could not charge the account tab (account=uplands-florist error=Unable to signal external workflow because it was not found)`,
then the booking completes; after the follow-up, `temporal workflow result --workflow-id
delivery-order-62403` shows `"billing":"not recorded"`.

ASK: "Now finance opens Uplands Florist's tab with a $16.25 charge (order 62404), and then
booking 62405 ($16.25) is delivered. What total will the tab log?"

STOP

DO (learner): finance opens the tab, then a new booking is charged:

```bash
npm run charge -- uplands-florist 62404 16.25
temporal workflow start --type bookDelivery --task-queue parcel-pigeon --workflow-id delivery-order-62405 --input '{"customer":"Uplands Florist","zone":"uplands","account":"uplands-florist"}'
npm run deliver -- 62405 Sam
```

The Worker logs
`[account-uplands-florist] Charge added (orderNumber=delivery-order-62405 price=$16.25 total=$32.50)`;
the result says `"billing":"recorded"`.

STOP

## Step 6: The test

ASK: "Will the tests still pass?"

STOP

DO (learner): `npm test`: `7 passing`, `1 pending` (no test books for an account yet).

DO: add the account test from `checkpoints/after-2-4/workflows.test.ts` (in **You drive** mode,
copy the file; two turns, as `AGENTS.md` says). What's new: it opens `account-test-shop` with Signal-With-Start,
books once for `test-shop` and once for `no-such-shop`, and asserts `billing` is `recorded` and
`not recorded`.

EXPECT: the second booking makes the test print a multi-line `[ERROR] Could not charge the account
tab {...}` block. That's the booking's own log line, and expected; the test still passes.

DO (learner): `npm test`: `8 passing`, `1 pending`.

STOP

## Wrap-up

Compare `app/src/` with `checkpoints/after-2-4/`.
Do this silently: mention it only if something differs, and fix that before the wrap-up
message.

Update `PROGRESS.md` (check off 2.4 with today's date).
Don't mention either in the wrap-up message.

SAY (under 80 words): a Workflow signals another through an external handle; the Service delivers
it and both histories record it; a missing receiver is an error the sender must decide about.
That ends Signals. Next, lesson 3.1: support asks a booking where the parcel is, with a Query.
Say "start lesson 3.1".

STOP
