# Lesson 3.2: When Things Fail

**Covers (Temporal 101):** How Temporal handles Activity failure, Activity Retry Policy example,
Hands-on exercise 3
**Time:** about 15 minutes. This is the lesson where Temporal clicks for most people.
**Starts from:** `checkpoints/after-3-1/`; dev server, Worker, and courier service running.
**Ends at:** `checkpoints/after-3-2/`.

## Learning goals

By the end the learner can:
- Describe what Temporal does when an Activity fails, and read the retry state in the UI.
- Configure a Retry Policy and explain each setting.
- Mark an error non-retryable, and say when to.
- Explain why a Workflow survives its Worker crashing.

---

## Step 0: State check (instructor)

Compare `app/src/` with `checkpoints/after-3-1/`. Run `curl "http://localhost:4545/quote?zone=harbor"`
to confirm the courier service is up.

## Step 1: The courier service goes down

SAY: Monday morning, the courier team's service crashes.

DO (learner): in the courier terminal, press Ctrl+C.

ASK: "Now you'll book a delivery while the pricing service is down. Predict: what does the client
print, and what will the Workflow's status be?"

STOP

EXPECT: tell them the Worker terminal will start printing a `[WARN] Activity failed` block for each
attempt (with long tokens and nested errors). Each block is one retry; that's the point of the
exercise.

DO (learner): run `npm run client -- Ada uplands`.

The client prints `Started Workflow ...` and then **waits**. No error.

## Step 2: Look inside

DO (learner): open the Workflow in the Web UI (it shows **Running**), or run the command below.
(`describe` has no status line while a Workflow is running; don't ask them for the status from
it. `temporal workflow list` shows status.)

```bash
temporal workflow describe --workflow-id <ID from the client output>
```

ASK: "Find the pending Activity. What's its attempt count, and what's the last failure?"

STOP

EXPECT: `describe` also shows `MaximumAttempts 0`. Tell them up front: 0 means *unlimited*, not
"never."

They'll see `getQuote` pending, the attempt count climbing (2, 3, 4...), and the last failure,
`fetch failed`. Have them run it again once or twice to watch the attempts go up.

SAY: Temporal is retrying `getQuote` for them, waiting longer between attempts each time. They
didn't write a single line of retry code. Note the Event History isn't filling up with failures:
the Service tracks attempts on the pending Activity and writes the final outcome to the history
once, which keeps histories small.

## Step 3: Recovery

ASK: "What do you think happens when the courier service comes back? Will you need to restart the
booking?"

STOP

DO (learner): restart the courier service with `npm run courier`, and watch the client terminal.

At the next retry, the client prints the result. That may take a while: under the default policy
the wait doubles after each failure, up to 100 seconds, so after a minute or two of outage the next
attempt can be over a minute away. Have them watch `temporal workflow describe` (or the UI) for
the next attempt while they wait. The booking then completes as if nothing had happened. That wait
is exactly what Step 4 tunes.

SAY: This is durable execution. The outage became a delay, not a lost booking and not a support
ticket.

## Step 4: The default Retry Policy, and tuning it

SAY: Without being told, Temporal retried with its default **Retry Policy** for Activities:

| Setting | Default | Meaning |
|---|---|---|
| `initialInterval` | 1 second | Wait before the first retry |
| `backoffCoefficient` | 2 | Each wait is this much longer than the last |
| `maximumInterval` | 100 x initial (100 s) | The wait never grows past this |
| `maximumAttempts` | unlimited | Keep trying until it succeeds (or a timeout or cancel stops it) |
| `nonRetryableErrorTypes` | none | Error types that should not be retried |

ASK: "For a customer waiting on a price, is a 100-second gap between retries reasonable? What would
you set the maximum to?"

STOP

DO (learner): add a `retry` block to the `proxyActivities` options in `workflows.ts`, after the
`startToCloseTimeout` line. The whole call should then read:

```typescript
const { getQuote } = proxyActivities<typeof activities>({
  startToCloseTimeout: '5 seconds',
  retry: {
    initialInterval: '1 second',
    backoffCoefficient: 2,
    maximumInterval: '10 seconds',
  },
});
```

SAY: They could also set `maximumAttempts`, but think about what it means: when the attempts run
out, the Activity fails and the error goes to the Workflow, which (unless it catches it) fails the
booking. For an outage that will end, retrying until it does is usually right. Note: Workflows
themselves don't retry by default; it's Activities that do.

## Step 5: Some failures shouldn't be retried

DO (learner): restart the Worker, then book to a zone that doesn't exist:

```bash
npm run client -- Bo moon
```

ASK: "What's happening now, and will it ever succeed?"

STOP

It retries forever: the courier service returns HTTP 400 for an unknown zone, the Activity throws,
and Temporal retries. But retrying can't fix bad input. Have them check `temporal workflow describe`
to see the attempts and the 400 error. Then they'll stop it by hand.

ASK: "You're about to terminate this Workflow from the CLI. Predict: what will the client that's
still waiting on it do?"

STOP

DO (learner):

```bash
temporal workflow terminate --workflow-id <ID>
```

The waiting client exits with a `WorkflowFailedError` that mentions `TerminatedFailure`: the result
it was waiting for will never come, so it reports why. That's expected.

SAY: The fix is to tell Temporal this failure is final. Temporal decides this by the error's
*type*, not by your intent: an `ApplicationFailure` created with `nonRetryable` stops the retries.
(The same type matters in Workflow code: throwing an `ApplicationFailure` there fails the Workflow,
while a plain `Error` only fails the Workflow Task, as in lesson 3.1.) Update `getQuote` in
`activities.ts`: this is the whole file, so replace everything in it with:

```typescript
import { ApplicationFailure } from '@temporalio/activity';
import { COURIER_URL } from './config';
import type { Quote } from './shared';

export async function getQuote(zone: string): Promise<Quote> {
  const response = await fetch(`${COURIER_URL}/quote?zone=${encodeURIComponent(zone)}`);
  if (response.status === 400) {
    // A bad zone will be just as bad on the next attempt, so don't retry it.
    const body = (await response.json()) as { error: string };
    throw ApplicationFailure.nonRetryable(body.error, 'UnknownZone');
  }
  if (!response.ok) {
    throw new Error(`Courier service returned HTTP ${response.status}`);
  }
  return (await response.json()) as Quote;
}
```

DO (learner): restart the Worker and run `npm run client -- Bo moon` again.

EXPECT: before they run it, tell them the client will print about 40 lines of nested errors with
stack traces, and how to read it: look for the three names in order and skip the rest.
- `WorkflowFailedError`: the Workflow failed.
- caused by `ActivityFailure`: because an Activity failed.
- caused by `ApplicationFailure: Unknown zone "moon". Zones: harbor, midtown, uplands`: here's why.
About `retryState`: each layer of the chain has its own `retryState`, describing that layer's
retries. The `ActivityFailure` layer says why the Activity stopped retrying (here
`NON_RETRYABLE_FAILURE`). The outer `WorkflowFailedError` may say `RETRY_POLICY_NOT_SET`. That refers to the *Workflow's*
own retry policy (Workflows don't retry by default), not the Activity retry policy they set.

This time it fails fast, and the Workflow shows **Failed** in the UI. The chain tells you which
Activity failed and why, all the way from the client.

SAY: The rule: retry what might succeed later (timeouts, outages, rate limits); fail fast on what
won't (bad input, permission denied, not found). An alternative to throwing from the Activity is
listing error types in the policy's `nonRetryableErrorTypes`.

## Step 6: Exercise 3: the Worker crashes too

SAY: Last test, and the most convincing one. The pricing service is down *and* the server running
the Worker dies.

DO (learner), one at a time (the dev server stays running throughout; it plays the Temporal
Service):
1. Stop the courier service (Ctrl+C).
2. Run `npm run client -- Eve midtown`. It waits, retrying.
3. Stop the **Worker** (Ctrl+C). Now none of the app's processes are running except the waiting
   client. Only the Temporal Service (the dev server) still knows about Eve's booking.

Note for the learner: Ctrl+C shuts the Worker down cleanly (it prints that it's stopping), so it
won't *feel* like a crash. For this exercise it's equivalent: no Activity attempt is in flight
while the courier is down, so a hard kill would leave the Service in the same state.

ASK: "The Worker that was running this booking is gone. Predict: when you bring everything back,
does the booking finish, start over, or stay lost?"

STOP

DO (learner):
4. Look at the Workflow in the Web UI (or `temporal workflow list`): still **Running**. The
   Service has kept it.
5. Start the courier service, then start the Worker.

The client prints Eve's confirmation within about 10 seconds: the next retry, using the
`maximumInterval` they set in Step 4.

SAY: Walk through what happened, in order:
1. While no Worker was running, the Service kept the Workflow and kept the `getQuote` retry
   schedule on its own.
2. The new Worker picked up the next `getQuote` Activity Task and ran it. No replay was needed for
   that: an Activity Task is self-contained.
3. When the Activity completed, the Service scheduled a Workflow Task. The new Worker had never seen
   this booking, so it **replayed** the Event History to rebuild the Workflow up to
   `await getQuote`, handed it the quote, and ran it to the end.

That's the promise from lesson 1.2, demonstrated: crashes become pauses.

One more detail: if the Worker had died *while* an Activity attempt was running, the Service would
only find out when that attempt's Start-To-Close Timeout ran out. That timeout is how Temporal
detects a crashed Worker, and why it should be set (lesson 3.1).

## Common confusions

- "Does a failed Activity fail the Workflow?" Only after retries are exhausted or the error is
  non-retryable, and then only if the Workflow doesn't catch it. A Workflow can `try/catch` an
  Activity call like any other async function.
- "If the Activity retries, could it run twice?" Yes: if an attempt does its work and then the
  Worker dies before reporting success, Temporal will run it again. Activities should be safe to
  repeat (idempotent). Lesson 3.3 shows one way.

## Wrap-up

Update `PROGRESS.md`. Ask if anything here was surprising, and note it there.

SAY (under 80 words): last build lesson next, receipts and a walk through the whole app. Type
"start lesson 3.3", with the courier service and Worker running again.

STOP
