# Lesson 2.2: Logs and Results

**Covers (Temporal 102):** Logging in Workflows and Activities, customizing the logger, retrieving
the result of a Workflow Execution started elsewhere
**Time:** about 10 minutes
**Starts from:** `checkpoints/after-2-1/`; dev server, courier service, and Worker running.
**Ends at:** `checkpoints/after-2-2/`.

## Learning goals

By the end the learner can:
- Log from Workflow code and from Activity code with the SDK's loggers, and say why not `console.log`.
- Customize how the Worker prints log entries.
- Look up any Workflow Execution's status and result from code, given only its ID.

---

## Step 0: State check (instructor)

Compare `app/src/` with `checkpoints/after-2-1/`.

## Step 1: Why a special logger

SAY: Operations wants to see what bookings are doing. Each SDK package exports a `log`:
`@temporalio/workflow` for Workflow code, `@temporalio/activity` for Activity code. They add
context to every entry automatically (which Workflow, which Activity, which attempt).

ASK: "There's one more reason Workflow code should use the SDK's `log` instead of `console.log`.
Think back to replay: when a Worker rebuilds a Workflow's state, it re-runs the code from the top.
What would plain `console.log` do during a replay?"

STOP

SAY: It would print every line again, as if the booking had run twice. The Workflow logger knows
when it's replaying and stays quiet. They'll watch that happen in lesson 2.3.

## Step 2: Add log lines

DO: in `workflows.ts`, import `log` from `@temporalio/workflow` and add three lines to
`bookDelivery`: `Booking started` as its first line, `Quote received` right after the `getQuote`
line, and `Booking complete` just before the `return`. Here `...` stands for the lines in between,
which stay as they are; nothing is replaced:

```typescript
  log.info('Booking started', { customer: request.customer, zone: request.zone });
  const quote = await getQuote({ zone: request.zone });
  log.info('Quote received', { price: quote.price });
  ...
  log.info('Booking complete', { receiptPath });
  return { confirmation, receiptPath };
```

In `activities.ts`, import `log` from `@temporalio/activity` (next to `ApplicationFailure`) and add
the first line of `getQuote`:

```typescript
  log.info('Asking the courier service for a quote', { zone: request.zone });
```

SAY: The second argument is structured data: key-value pairs a log system can search, rather than
text glued into the message.

DO (learner): restart the Worker and book one: `npm run client -- Linus uplands 1002`.

ASK: "Find 'Quote received' in the Worker terminal. How many lines does that one entry take, and
what's in it besides your price?"

STOP

EXPECT: each entry is a multi-line block with many fields, including a long `taskToken` on the
Activity's entry. That's the SDK's default format.

They'll see the `price`, plus `workflowId`, `runId`, `workflowType`, `taskQueue`, `namespace`, and
more. Useful context, but hard to scan.

## Step 3: One line per entry

SAY: The Worker's logger is configurable. `Runtime.install` (from `@temporalio/worker`) sets it
once per process, before any Worker is created. `DefaultLogger` takes a minimum level and a
function that receives each entry.

DO: in `worker.ts`, add `DefaultLogger` and `Runtime` to the import from `@temporalio/worker`,
and add this above `async function run()` (show it; in **You drive** mode offer to paste it, since
it's formatting code, not Temporal code):

```typescript
// One line per log entry, instead of the SDK's default multi-line output (lesson 2.2).
// The SDK adds these attributes to every entry; print only the Workflow ID and your own attributes.
const SDK_ATTRIBUTES = new Set([
  'sdkComponent', 'taskQueue', 'namespace', 'runId', 'workflowRunId', 'workflowType',
  'activityId', 'activityType', 'taskToken', 'isLocal', 'attempt', 'workflowId',
]);
const format = (value: unknown) =>
  typeof value === 'string' ? value : value instanceof Error ? value.message : JSON.stringify(value);
Runtime.install({
  logger: new DefaultLogger('INFO', ({ level, message, meta, timestampNanos }) => {
    const time = new Date(Number(timestampNanos / 1_000_000n)).toISOString().slice(11, 19);
    const id = meta?.workflowId ? ` [${meta.workflowId}]` : '';
    const attrs = Object.entries(meta ?? {})
      .filter(([key]) => !SDK_ATTRIBUTES.has(key))
      .map(([key, value]) => `${key}=${format(value)}`)
      .join(' ');
    console.log(`${time} ${level}${id} ${message}${attrs ? ` (${attrs})` : ''}`);
  }),
});
```

If TypeScript is new to them: `1_000_000n` is a BigInt (the timestamp is in nanoseconds, too big
for an ordinary number), and `?.` reads a property only if the object exists.

DO (learner): restart the Worker, then `npm run client -- Linus uplands 1003`.

The Worker now prints lines like:

```
15:45:42 INFO [delivery-order-1003] Booking started (customer=Linus zone=uplands)
15:45:42 INFO [delivery-order-1003] Asking the courier service for a quote (zone=uplands)
15:45:43 INFO [delivery-order-1003] Quote received (price=$16.25)
15:45:43 INFO [delivery-order-1003] Booking complete (receiptPath=receipts/delivery-order-1003.txt)
```

The times are UTC, so they may not match their clock.

ASK: "Which of those four lines came from an Activity, and which from the Workflow?"

STOP

(The second is the Activity's; the rest are the Workflow's. In production they'd send entries to
a log system instead of the console; the same function is where that would go.)

## Step 4: Looking up a booking later

SAY: Support's second request: "a customer calls with an order number; what happened?" The client
that started a booking waited for its result. But anyone with the ID can get a **handle** to the
Workflow Execution later, from any process.

DO: create `app/src/status.ts` (`npm run status` is already defined in `package.json`):

```typescript
import { Client, Connection } from '@temporalio/client';
import { TEMPORAL_ADDRESS, TEMPORAL_API_KEY, TEMPORAL_NAMESPACE } from './config';
import type { bookDelivery } from './workflows';

// npm run status -- <workflow ID>
// Looks up a booking that some other process started, possibly long ago.
async function run() {
  const [workflowId] = process.argv.slice(2);
  if (!workflowId) {
    throw new Error('Usage: npm run status -- <workflow ID>');
  }
  const connection = await Connection.connect({
    address: TEMPORAL_ADDRESS,
    tls: Boolean(TEMPORAL_API_KEY),
    apiKey: TEMPORAL_API_KEY,
  });
  const client = new Client({ connection, namespace: TEMPORAL_NAMESPACE });

  const handle = client.workflow.getHandle<typeof bookDelivery>(workflowId);
  const description = await handle.describe();
  console.log(`Status: ${description.status.name}`);
  if (description.status.name === 'COMPLETED') {
    const result = await handle.result();
    console.log(`Result: ${result.confirmation}`);
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
```

STOP

SAY (REQUIRED if `PROGRESS.md` says they're new to TypeScript; one sentence otherwise):
`getHandle<typeof bookDelivery>` tells TypeScript which Workflow it is, so `result()` is typed as
`BookingResult`. (The `<...>` passes a type, not a value, and `typeof bookDelivery` is "the type of
that function".) `import type` brings in only the type, not the Workflow code itself.
`describe()` asks the Temporal Service for the execution's current state.

ASK: "Predict what `npm run status -- delivery-order-1001` prints, and then what it prints for an
order that never existed, like `delivery-order-999`."

STOP

DO (learner): run both.

EXPECT: the second one exits with a `WorkflowNotFoundError` and a stack trace. That's the honest
answer: there's no such booking (or it was deleted after the retention period from lesson 2.1).

The first prints `Status: COMPLETED` and Grace's confirmation. `result()` returned at once,
because the booking had already finished; on a running booking it would wait.

## Wrap-up

Compare `app/src/` with `checkpoints/after-2-2/`.

Update `PROGRESS.md` (check off 2.2 with today's date).

SAY (under 80 words): Workflows and Activities each have a `log` that adds context and stays
quiet during replay; the Worker decides how entries are printed; any process can look up a
booking by ID. Next, lesson 2.3: a follow-up message that waits, durably. Say "start lesson 2.3".

STOP
