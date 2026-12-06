# Cheat Sheet

The vocabulary and commands from Interacting with Workflows on one page. Read it any time, or ask
your AI tutor to explain any line. The basics from Temporal 101 and 102 are summarized at the end.

## Words

| Term | Meaning |
|---|---|
| **Signal** | An asynchronous, one-way message to a running Workflow Execution. The Temporal Service records it in the Event History (`WorkflowExecutionSignaled`) before the Workflow code sees it. The sender gets no answer, only confirmation that it was recorded. |
| **Signal handler** | The function a Workflow registers with `setHandler(signalDef, fn)` to react to a Signal. Register every handler at the top of the Workflow, before the first `await`. Signals that arrive before their handler exists are held and handed over when it's registered. Calling `setHandler` again for the same name replaces the handler for Signals that arrive afterward. A single Workflow Execution has limits on how many Signals it can receive and send (see https://docs.temporal.io), so very chatty senders batch their news. |
| **Default Signal handler** | `setDefaultSignalHandler(fn)`: receives every Signal whose name has no handler of its own. Without one, such Signals are held silently. |
| **`condition`** | `await condition(() => ...)`: a durable wait in Workflow code that resumes once the function returns true (re-checked as Signals and other events arrive). |
| **Signal-With-Start** | One atomic call: signal the Workflow with this ID if it's running, otherwise start it and deliver the Signal as its first message. From a client or the CLI, not from a Workflow. |
| **Entity Workflow** | A long-lived Workflow that represents one thing (here, one account's tab), rather than one task. |
| **Continue-As-New** | End the current run and start a fresh one with the same Workflow ID, a new Event History, and new input. Anything not in that input, including Signals still waiting to be processed, is gone. `workflowInfo().continueAsNewSuggested` turns true when the history is getting large. The new input is a payload, and payloads have a size limit (see the docs), so keep carried state small. |
| **External Workflow handle** | `getExternalWorkflowHandle(id)` in Workflow code: lets one Workflow signal (or cancel) another. The Temporal Service delivers it and records it in both histories. |
| **Query** | A synchronous, read-only request that returns a value from a Workflow's state. Not recorded in the history. A Worker answers it by replaying if needed, so it works on closed Workflows but fails when no Worker is polling. A Query handler must not change state, start Activities or Timers, or be `async`. |
| **Visibility** | The Temporal Service's searchable index of Workflow Executions. |
| **List Filter** | A SQL-like condition over Search Attributes: `=`, `!=`, `AND`, `OR`, `IN`, `BETWEEN`, `STARTS_WITH`. Used by `temporal workflow list --query` and `client.workflow.list({ query })`. |
| **Search Attribute** | An indexed field of a Workflow Execution. Built-in ones include `WorkflowType`, `WorkflowId`, `ExecutionStatus`, `StartTime`. Custom ones (here `DeliveryZone`, `DeliveryStage`) must be created on the Service first, with a type: Keyword, Text, Int, Double, Bool, Datetime, or KeywordList. Values are stored unencrypted: no personal data. |
| **Typed Search Attribute key** | `defineSearchAttributeKey('DeliveryZone', SearchAttributeType.KEYWORD)` from `@temporalio/common`. Used with `typedSearchAttributes` at start, `upsertSearchAttributes` in the Workflow, and `typedSearchAttributes.get(key)` when reading. (The untyped `searchAttributes` option is deprecated in SDK 1.27.) |
| **Upsert** | `upsertSearchAttributes([{ key, value }])` in Workflow code: set or change a Search Attribute while the Workflow runs. `value: null` clears it. |
| **Cancel request** | Asks a Workflow to stop. It arrives as a `CancelledFailure` thrown at whatever the Workflow is awaiting. The Workflow can clean up, then ends as Canceled. |
| **`isCancellation(err)`** | True for a cancellation, including one wrapped in an `ActivityFailure` or child Workflow failure. Prefer it to `instanceof CancelledFailure`. |
| **Cancellation Scope** | A node in a tree of cancellable work. Every Workflow runs in a root scope that a cancel request cancels. Anything started in a canceled scope is canceled at once. |
| **`CancellationScope.nonCancellable(fn)`** | Runs `fn` in a child scope that ignores its parent's cancellation: where cleanup after a cancel goes. |
| **`CancellationScope.withTimeout(d, fn)`** | Runs `fn` in a child scope that cancels itself after `d`: a race between a Timer and the work. |
| **`consideredCancelled`** | On `CancellationScope.current()`: whether this scope or a parent was canceled. False after your own `withTimeout` fired; true after a cancel from above. |
| **`ActivityCancellationType`** | How a Workflow waits for a canceled Activity: `TRY_CANCEL` (default: ask and move on), `WAIT_CANCELLATION_COMPLETED` (wait until the Activity has finished canceling), `ABANDON` (don't ask the Activity at all). |
| **Heartbeat** | `heartbeat(details)` in an Activity: proof of life, progress details for the next attempt (`activityInfo().heartbeatDetails`), and the only way a running Activity hears it was canceled. |
| **Heartbeat Timeout** | If an attempt sends no heartbeat for this long, the Service fails it and retries, instead of waiting for the Start-To-Close Timeout. |
| **Heartbeat throttling** | The Worker sends at most one heartbeat per interval (by default 80% of the Heartbeat Timeout, capped at 60 seconds; 30 seconds when there's no Heartbeat Timeout), so a cancel can take that long to reach the Activity. (Local Activities can be canceled without heartbeats; the docs explain why.) |
| **Asynchronous Activity completion** | An Activity hands its task token to an outside system and throws `CompleteAsyncError`; the system later completes or fails it through a client. Nothing on the Worker runs for it meanwhile. |
| **Task token** | Identifies one attempt of one Activity. A retry gets a new one. Anyone holding it can complete that attempt: treat it as a secret. Some SDK warnings (such as `Activity not found on completion`) print one, so treat Worker logs with care too. |
| **Update** | (Not used in this course.) A message like a Signal that also returns a result to the sender and can be validated first. `defineUpdate`, `handle.executeUpdate`. |

## Commands

```bash
# The processes (each in its own terminal; app/ for the npm ones)
temporal server start-dev --search-attribute DeliveryZone=Keyword --search-attribute DeliveryStage=Keyword
                                              # from lesson 4.2; before that, plain temporal server start-dev
npm run courier                               # courier pricing service on port 4545
npm run worker                                # the Worker
npm run dispatch                              # the dispatch board on port 4546 (from lesson 5.2)

# The app's scripts (in app/)
npm run client -- Ada harbor 62101 "Ring twice"   # book: customer, zone, order number, instructions
npm run deliver -- 62101 Rosa                     # send parcelDelivered
npm run charge -- harbor-bakery 62301 8.00        # Signal-With-Start a charge onto a tab (no $)
npm run status -- delivery-order-62101            # status, Search Attributes, and the getStatus Query
npm run find -- 'DeliveryZone = "harbor"'         # list bookings matching a List Filter
npm run cancel -- 65101                           # ask a booking to cancel
npm run accept -- 66101 Rosa [--decline]          # the courier's app: complete or fail requestCourier
npm test                                          # all tests (the courier service must be running)

# Starting a booking from the CLI (with its zone, from lesson 4.1)
temporal workflow start --type bookDelivery --task-queue parcel-pigeon --workflow-id delivery-order-64102 \
  --input '{"customer":"Ben","zone":"uplands"}' --search-attribute 'DeliveryZone="uplands"'

# Signals and Queries
temporal workflow signal --workflow-id ID --name parcelDelivered --input '{"courier":"Rosa"}'
temporal workflow signal --workflow-id ID --name updateInstructions --input '"Door code 4521"'
temporal workflow signal-with-start --workflow-id account-NAME --type accountTab --task-queue parcel-pigeon \
  --input '{"account":"NAME","totalCents":0,"charges":0,"pending":[]}' \
  --signal-name addCharge --signal-input '{"orderNumber":"1","price":"$3.00"}'
temporal workflow query --workflow-id ID --name getStatus
temporal workflow result --workflow-id ID         # a closed Workflow's result or failure

# Finding Workflows
temporal workflow list --query 'WorkflowType = "bookDelivery" AND ExecutionStatus = "Running"'
temporal workflow count --query 'DeliveryZone = "harbor"'
temporal workflow show --workflow-id ID --run-id RUN_ID   # one run (after Continue-As-New)
temporal operator search-attribute list
temporal operator search-attribute create --name DeliveryZone --type Keyword
temporal operator search-attribute remove --name NAME --yes

# Canceling and terminating, one or many
temporal workflow cancel --workflow-id ID
temporal workflow cancel --query 'DeliveryZone = "harbor" AND ExecutionStatus = "Running"' --reason "harbor closed" --yes
temporal workflow terminate --query 'WorkflowType = "bookDelivery" AND ExecutionStatus = "Running"' --reason "old code" --yes
temporal batch list                               # batch jobs started with --query

# The dispatch board
curl -s localhost:4546/jobs                                            # open jobs
curl -s -X POST "localhost:4546/jobs/delivery-order-65201/accept?courier=Rosa"   # lesson 5.2's way to accept
```

## Code sketches

```typescript
// A Signal and a Query, defined once (messages.ts) and handled first thing in the Workflow
export const parcelDeliveredSignal = defineSignal<[DeliveryReport]>('parcelDelivered');
export const getStatusQuery = defineQuery<BookingStatus>('getStatus');
setHandler(parcelDeliveredSignal, (report) => { delivery = report; });
setHandler(getStatusQuery, () => ({ stage, instructions }));
await condition(() => delivery !== undefined);

// From a client
await client.workflow.getHandle(id).signal(parcelDeliveredSignal, { courier: 'Rosa' });
const status = await client.workflow.getHandle(id).query(getStatusQuery);
await client.workflow.signalWithStart(accountTab, { workflowId, taskQueue, args, signal: addChargeSignal, signalArgs });

// Cleanup after a cancel
try { /* ... */ } catch (err) {
  if (isCancellation(err)) {
    await CancellationScope.nonCancellable(() => sendCancellationNotice(/* ... */));
  }
  throw err;
}

// Race two things and cancel the loser (not used in the app)
const scope = new CancellationScope();
const work = scope.run(() => someActivity());
const winner = await Promise.race([work, sleep('1 minute').then(() => 'too slow')]);
if (winner === 'too slow') scope.cancel();

// React to cancellation without awaiting something cancellable
CancellationScope.current().cancelRequested.catch(() => log.info('Cancel requested'));

// Asynchronous completion: in the Activity, then in the outside system
await postJob({ taskToken: Buffer.from(activityInfo().taskToken).toString('base64') });
throw new CompleteAsyncError();
await client.activity.complete(taskToken, { courier: 'Rosa' });
await client.activity.fail(taskToken, ApplicationFailure.nonRetryable('Declined', 'CourierDeclined'));
await client.activity.heartbeat(taskToken, details);                 // an outside system reporting progress
await client.activity.complete({ workflowId, activityId }, result);  // addressing by IDs instead of a token
```

## The shape of the app

```
app/src/
  shared.ts            Task Queue name and types                    (safe for Workflow code)
  messages.ts          Signal and Query definitions                  (lessons 2.1 to 3.1)
  searchAttributes.ts  typed Search Attribute keys                   (lessons 4.1, 4.2)
  config.ts            addresses from the environment               (never imported by Workflow code)
  workflows.ts         bookDelivery and accountTab                   (deterministic; no I/O)
  activities.ts        Activities, including requestCourier          (I/O lives here)
  worker.ts            runs Workflows and Activities                 (you run this process)
  client.ts            books and waits for the result
  deliver.ts           the courier app's "Delivered" button          (lesson 2.1)
  charge.ts            finance's tool: Signal-With-Start a charge    (lesson 2.3)
  status.ts            status, Search Attributes, getStatus          (102, extended in 3.1 and 4.2)
  find.ts              operations' search                            (lesson 4.1)
  cancel.ts            the website's "Cancel" button                 (lesson 5.1)
  accept.ts            the courier app: accept or decline a job      (lesson 6.1)
  *.test.ts            Activity, Workflow, and replay tests
app/courier-service/   the pricing service (port 4545)
app/dispatch-service/  the dispatch board (port 4546)
```

## From Temporal 101 and 102, in one line each

- **Workflow**: your business process as code; each run is a Workflow Execution, named by a Workflow ID.
- **Activity**: a step that touches the outside world and may fail; retried by its Retry Policy; runs at least once.
- **Worker**: your process that polls a Task Queue and runs your Workflow and Activity code.
- **Task Queue**: the named queue that connects starters and Workers (`parcel-pigeon`).
- **Temporal Service**: stores histories, keeps time, hands out tasks; never runs your code.
- **Event History** and **replay**: the record of one execution, and re-running the code against it to rebuild state.
- **Workflow Task failure** vs **Workflow Execution failure**: a bug stalls and retries (Running); an `ApplicationFailure` ends it (Failed).
- **Cancel** vs **terminate**: cancel lets the code react; terminate closes it without running more code.
- **Time skipping**: the test environment jumps the clock while a Workflow only waits on Timers.
