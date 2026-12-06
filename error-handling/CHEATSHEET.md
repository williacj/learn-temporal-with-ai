# Cheat Sheet

The vocabulary and commands from this course on one page. Read it any time, or ask your AI tutor
to explain any line. The basics from Temporal 101 and 102 are summarized at the end.

## Words

| Term | Meaning |
|---|---|
| **Failure** / **error** | A failure is what happened (the card wasn't charged); an error is how code reports it (an exception, a status code). |
| **Platform failure** | Trouble in the machinery: a network drop, a service down or overloaded, a timeout, a crashed process. Nothing is wrong with the request itself. |
| **Application failure** | The business saying no, or a bug: a declined card, an unknown card, bad input. |
| **Transient** | Gone on the next try. Retry at once. |
| **Intermittent** | Clears after a wait, sometimes a long one. Retry with growing waits. |
| **Permanent** | No retry will fix it; something or someone must change. Don't retry. |
| **Forward / backward recovery** | Retry until the step succeeds and carry on / undo what was already done. |
| **`ApplicationFailure`** | The SDK's error class for failures you mean. `ApplicationFailure.create({ message, type, nonRetryable, details, cause })`. From an Activity, `nonRetryable` stops retries; from a Workflow, it fails the Workflow Execution. |
| **Failure type** | The `type` string on an `ApplicationFailure` (`CardDeclined`), which callers test and Retry Policies match. A plain `Error` arrives typed as its class name (`Error`). |
| **`ActivityFailure`** | What Workflow code catches when an Activity call fails. The Activity's own error is its `cause`. |
| **Failure classes** | All extend `TemporalFailure`: `ApplicationFailure`, `ActivityFailure`, `TimeoutFailure`, `CancelledFailure`, `TerminatedFailure`, `ServerFailure`, `ChildWorkflowFailure`. Your code throws only `ApplicationFailure`; never subclass them. |
| **`WorkflowFailedError`** | What the client gets when a Workflow fails, is canceled, or is terminated. Its `cause` says why. |
| **Workflow Task failure** | Workflow code threw a plain `Error` (or broke determinism). Treated as a bug: the Workflow stays **Running** and the task is retried until a fix is deployed. No Retry Policy applies. |
| **Workflow Execution failure** | Workflow code threw an `ApplicationFailure` (or let an Activity's failure escape). The Workflow closes as **Failed**. |
| **Retry Policy** | How the Temporal Service retries a failed Activity: `initialInterval`, `backoffCoefficient`, `maximumInterval`, `maximumAttempts` (0 = no limit), `nonRetryableErrorTypes`. Default: 1 s, x2, up to 100 s, no limit. Recorded with each scheduled Activity, so a Worker restart doesn't change it for Activities already scheduled. |
| **`nonRetryable` vs `nonRetryableErrorTypes`** | The Activity decides for every caller / each caller's Retry Policy decides. |
| **Start-to-close timeout** | Longest one attempt may take. How a crashed attempt is detected when there's no heartbeat timeout. |
| **Schedule-to-close timeout** | Longest the whole Activity may take, retries included. The "stop trying" limit. |
| **Schedule-to-start timeout** | Longest an Activity may wait in its Task Queue for a Worker. Not retried. |
| **`retryState`** | On a failed Activity: why retrying stopped (`RETRY_STATE_NON_RETRYABLE_FAILURE`, `RETRY_STATE_TIMEOUT`, ...). |
| **Workflow timeouts** | Execution (all runs), run (one run), task (one Workflow Task, default 10 s). When a Workflow times out, none of its code runs. Rarely what you want. |
| **At least once** | An Activity may run more than once: an attempt can time out or lose its Worker after doing its work. |
| **Idempotent** | Doing it twice has the same effect as doing it once. |
| **Idempotency key** | A value sent with a request so the receiver does it once per key. Here: `` `${activityInfo().workflowExecution?.runId}-${activityInfo().activityId}` ``. |
| **`activityInfo()`** | The current attempt's details inside an Activity: `attempt`, `activityId`, `workflowExecution` (`workflowId`, `runId`), `heartbeatDetails`. |
| **Heartbeat** | `heartbeat(details)` from an Activity: "still alive, and here's my progress". Throttled by the SDK (80% of the heartbeat timeout, or 30 s without one). |
| **Heartbeat timeout** | No heartbeat for this long means the attempt is dead: retry now. |
| **Heartbeat details** | The last progress recorded; the next attempt reads it from `activityInfo().heartbeatDetails`. |
| **Reset** | Start a new run of a Workflow from a chosen Workflow Task; earlier steps are replayed (not re-run), later ones done again. New run ID. |
| **Saga** | Steps, each with a compensation; on failure, run the compensations of the steps done, in reverse. |
| **Compensation** | An Activity that undoes a step. Safe to repeat, safe when there's nothing to undo, registered before its step, retried until it works. |
| **Cancel** | A request to stop. The Workflow's code is told, may clean up, and closes as **Canceled**. |
| **Terminate** | A forced stop. No Workflow code runs; closes as **Terminated**. |
| **`CancellationScope.nonCancellable`** | Runs code that a Workflow's cancellation can't cancel. Where cleanup goes. |
| **`cancellationSignal()`** | An `AbortSignal` in an Activity that fires when the Activity is canceled (the news arrives with a heartbeat). |
| **`cancellationType`** | On Activity options: `TRY_CANCEL` (default: don't wait), `WAIT_CANCELLATION_COMPLETED` (wait until the Activity has stopped), `ABANDON`. |

## Commands

```bash
# The processes (each in its own terminal; app/ for the npm ones)
temporal server start-dev                 # local Temporal Service; Web UI at http://localhost:8233
npm run courier                           # courier service on port 4545
npm run payments                          # payment service on port 4546
npm run worker                            # the Worker (prints its process ID)

# Bookings (in app/)
npm run client -- Ada harbor 2101                     # customer, zone, order number [, instructions]
CARD=card-0002 npm run client -- Bo harbor 2102       # a card that's declined
npm run status -- delivery-order-2101
npm test

temporal workflow start --type bookDelivery --task-queue parcel-pigeon \
  --workflow-id delivery-order-2201 --input '{"customer":"Cy","zone":"harbor"}'    # no card
temporal workflow list
temporal workflow describe --workflow-id ID      # pending Activities: attempt, last failure, heartbeats
temporal workflow show --workflow-id ID          # the Event History (--detailed for every field)
temporal workflow cancel --workflow-id ID
temporal workflow terminate --workflow-id ID --reason "why"
temporal workflow reset --workflow-id ID --event-id N --reason "why"

# The payment service (any folder)
curl -s localhost:4546/health                                       # running? which mode?
curl -s -X POST "localhost:4546/mode?set=down"                      # normal | hiccup | busy | down | slow
curl -s "localhost:4546/charges?reference=delivery-order-2101"      # the ledger for one booking
curl -s -X POST localhost:4546/refunds -H 'content-type: application/json' \
  -d '{"reference":"delivery-order-2101"}'                          # refund by hand

# The courier service
curl "http://localhost:4545/quote?zone=harbor"
curl -s localhost:4545/assignments                                  # which courier holds which order
curl -s -X POST "localhost:4545/release?order=delivery-order-2101"  # release by hand

# Crashing the Worker on purpose (lesson 3.4)
kill -9 <process ID from the Worker's start line>
```

## The shape of the app

```
app/src/
  shared.ts            Task Queue name and types          (safe for Workflow code)
  config.ts            addresses from the environment     (never imported by Workflow code)
  workflows.ts         bookDelivery and its Activity options, the Saga
  activities.ts        getQuote, chargeCard, dispatchCourier, refundCharges, releaseCourier, ...
  worker.ts            runs Workflows and Activities
  client.ts            starts a booking, prints the result or why it failed
  status.ts            looks up a booking by ID
  *.test.ts            tests
app/payment-service/   the card processor stand-in (port 4546)
app/courier-service/   quotes and dispatch (port 4545)
```

## From Temporal 101 and 102, in one line each

- **Workflow**: your business process as code; each run is a Workflow Execution, named by a Workflow ID.
- **Activity**: a step that touches the outside world and may fail; Temporal retries it by its Retry Policy.
- **Worker**: your process that polls a Task Queue and runs your Workflow and Activity code.
- **Task Queue**: the named queue that connects starters and Workers (`parcel-pigeon`).
- **Temporal Service**: stores histories, keeps time, runs retries and timeouts; never runs your code.
- **Event History**: the append-only record of one Workflow Execution; no event per Activity retry.
- **Replay**: re-running Workflow code against its history to rebuild state, without redoing finished steps.
- **Timer**: a durable wait (`sleep`) kept by the Temporal Service.
- **`REJECT_DUPLICATE`**: the Workflow ID Reuse Policy that makes each order number usable once.
