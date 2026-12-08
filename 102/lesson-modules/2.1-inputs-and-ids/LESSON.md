# Lesson 2.1: Inputs, Results, and IDs

**Covers (Temporal 102):** Input parameters and return values, best practices for them, Workflow
IDs and their uniqueness, Workflow ID Reuse and Conflict Policies, retention
**Time:** about 15 minutes
**Starts from:** `app/src/` as shipped; dev server, courier service, and Worker running.
**Ends at:** `checkpoints/after-2-1/`.

## Learning goals

By the end the learner can:
- Explain why Temporal recommends one object as the input (and output) of Workflows and Activities.
- Add a field to a Workflow's input without breaking callers that don't send it.
- Choose a meaningful Workflow ID, and use the Workflow ID Reuse Policy to make duplicates impossible.
- Say what the retention period is and how it limits that guarantee.

---

## Step 0: State check (instructor)

Compare `app/src/` with the shipped start state. `greetCustomer` should be the one-line version
(lesson 1.2's experiment undone).

## Step 1: The request

SAY: Read them the couriers' request from `company-context/PARCEL_PIGEON.md`: customers want to
leave instructions like "ring twice," and they should appear on the receipt.

DO (learner): look at `bookDelivery`'s signature in `app/src/workflows.ts` and `DeliveryRequest`
in `app/src/shared.ts`.

ASK: "`bookDelivery` takes one object, `DeliveryRequest`, not `(customer, zone)`. Why might that
be the better shape for something that will run for a long time and change over the years?"

STOP

SAY: Two reasons. Adding a field to an object doesn't change the function's signature, so
existing callers keep working. And arguments are recorded in the Event History, so a Workflow
started last week with the old shape may be replayed by this week's code: an optional new field
just reads as `undefined`. The same advice applies to Activities and to results. Now look at
`writeReceipt(workflowId, customer, confirmation)`: three positional strings, the shape to avoid.

## Step 2: Make the change

DO: walk through these edits one file at a time, checking each:

1. `shared.ts`: add an optional field to `DeliveryRequest`, and three new types. Replace the
   `DeliveryRequest` interface with this block (its first interface is the new `DeliveryRequest`;
   the other three go below it). `TASK_QUEUE` and `Quote` stay as they are:

```typescript
export interface DeliveryRequest {
  customer: string;
  zone: string;
  // Added in 102 lesson 2.1. Optional, so callers that don't send it keep working.
  instructions?: string;
}

export interface QuoteRequest {
  zone: string;
}

export interface ReceiptRequest {
  workflowId: string;
  customer: string;
  confirmation: string;
  instructions?: string;
}

export interface BookingResult {
  confirmation: string;
  receiptPath: string;
}
```

2. `activities.ts`: `getQuote` takes a `QuoteRequest`. These two lines replace its first two
   lines (the `export async function getQuote(zone: string)` line and the `const response` line);
   the rest of `getQuote` stays:

```typescript
export async function getQuote(request: QuoteRequest): Promise<Quote> {
  const response = await fetch(`${COURIER_URL}/quote?zone=${encodeURIComponent(request.zone)}`);
```

and `writeReceipt` takes a `ReceiptRequest` and adds an `Instructions:` line when there are some.
Replace the whole `writeReceipt` function with:

```typescript
export async function writeReceipt(request: ReceiptRequest): Promise<string> {
  await mkdir('receipts', { recursive: true });
  const path = `receipts/${request.workflowId}.txt`;
  const lines = ['PARCEL PIGEON RECEIPT', `Customer: ${request.customer}`, request.confirmation];
  if (request.instructions) {
    lines.push(`Instructions: ${request.instructions}`);
  }
  lines.push(`Workflow ID: ${request.workflowId}`, '');
  // Overwriting the same file makes this safe to run twice, which can happen on a retry.
  await writeFile(path, lines.join('\n'));
  return path;
}
```

Update the type import at the top to `import type { Quote, QuoteRequest, ReceiptRequest } from './shared';`.

3. `workflows.ts`: pass objects, and return both the confirmation and the receipt path. Replace
   the whole `bookDelivery` function with:

```typescript
export async function bookDelivery(request: DeliveryRequest): Promise<BookingResult> {
  const quote = await getQuote({ zone: request.zone });
  const confirmation = `${request.customer}, your parcel to ${quote.zone} costs ${quote.price} and arrives in about ${quote.eta}.`;
  const receiptPath = await writeReceipt({
    workflowId: workflowInfo().workflowId,
    customer: request.customer,
    confirmation,
    instructions: request.instructions,
  });
  return { confirmation, receiptPath };
}
```

(Import `BookingResult` alongside `DeliveryRequest`.)

Run `npm run typecheck` (in `app/`). It passes, but `client.ts` isn't done: it still prints the
result as if it were a string, and TypeScript doesn't object to an object inside a template
string, so the client would print `Result: [object Object]`. That's the next step.

STOP

## Step 3: IDs that mean something

SAY: Read the support team's complaint: a customer was double-booked when the website retried a
request, and nobody can find a booking from a phone call. Today the client names each Workflow
`delivery-ada-<timestamp>`: random, so a retried request makes a second booking, and support
can't guess it.

ASK: "Parcel Pigeon's website gives every order a number. How could the Workflow ID solve both
problems?"

STOP

SAY: Use the business identifier: `delivery-order-<order number>`. Support can type it in, and
Temporal won't run two open Workflows with the same ID. A second start while one is running fails
by default; the **Workflow ID Conflict Policy** can instead return the running one, or terminate it
and start the new one. But a *closed* one can be reused by default. The **Workflow ID Reuse
Policy** controls that: `REJECT_DUPLICATE` refuses any reuse, so an order can be booked at most
once.

DO: update `client.ts`: read an order number and instructions from the arguments, use the new ID
and policy, and print both result fields. Two edits inside `run()`:

1. Replace the line `const [customer = 'Ada', zone = 'harbor'] = process.argv.slice(2);` with:

```typescript
  // npm run client -- <customer> <zone> [order number] [instructions]
  const [customer = 'Ada', zone = 'harbor', orderNumber = String(Date.now()), instructions] =
    process.argv.slice(2);
```

2. Replace everything from `const handle = await client.workflow.start(` through
   ``console.log(`Result: ${await handle.result()}`);`` with the block below. The lines between the
   two edits (`Connection.connect(...)` and `const client = new Client(...)`) stay as they are.

```typescript
  const handle = await client.workflow.start(bookDelivery, {
    taskQueue: TASK_QUEUE,
    // One booking per order number, ever: see lesson 2.1.
    workflowId: `delivery-order-${orderNumber}`,
    workflowIdReusePolicy: 'REJECT_DUPLICATE',
    args: [{ customer, zone, instructions }],
  });
  console.log(`Started Workflow ${handle.workflowId}`);
  const result = await handle.result();
  console.log(`Result: ${result.confirmation}`);
  console.log(`Receipt: ${result.receiptPath}`);
```

The whole finished `run()` function is in `checkpoints/after-2-1/client.ts`, if the learner wants
to compare. Then `npm run typecheck` should be clean, and the learner restarts the Worker.

STOP

## Step 4: Try it

DO (learner):

```bash
npm run client -- Grace midtown 1001 "Ring twice"
cat receipts/delivery-order-1001.txt
```

The receipt has an `Instructions: Ring twice` line.

ASK: "Now the website 'retries' the same order. Predict: what happens when you run exactly the
same command again?"

STOP

EXPECT: tell them first: the client will exit with a long error and a stack trace.

DO (learner): run the same command again. It fails with `WorkflowExecutionAlreadyStartedError`
and the message `Workflow execution already started`. No second booking, no second receipt.

## Step 5: The policy is per request

SAY: The policy is part of each start request, not a property of the ID. A caller that doesn't
ask for it gets the default.

ASK: "Predict: will the CLI, which doesn't set a reuse policy, be able to start
`delivery-order-1001` again? Note it also sends no `instructions` field, the old input shape."

STOP

DO (learner):

```bash
temporal workflow start --type bookDelivery --task-queue parcel-pigeon \
  --workflow-id delivery-order-1001 --input '{"customer":"Grace","zone":"midtown"}'
temporal workflow list
```

It starts, and completes. Two points: the old input shape still works (the optional field is
just missing), and the guarantee only holds if every caller asks for it. That's why it lives in
the one client the website uses. (The CLI can ask too: `--id-reuse-policy RejectDuplicate`.)

## Step 6: Retention

SAY: How long does Temporal remember that `delivery-order-1001` ever existed? A closed Workflow
Execution is kept for the Namespace's **retention period**, then deleted along with its history.

DO (learner): `temporal operator namespace describe --namespace default` and find
`WorkflowExecutionRetentionTtl`.

ASK: "What's the value, and what does it mean for `REJECT_DUPLICATE`?"

STOP

(`24h0m0s` on the dev server. After a closed booking is deleted, its ID can be used again, so
"never twice" really means "never twice within the retention period." Retention is a Namespace
setting; for a real Namespace, check its value rather than assuming. Keeping histories longer
than that takes extra setup: a self-hosted Service can turn on **archival** (copying closed
histories to long-term storage), and Temporal Cloud has its own export feature. See
https://docs.temporal.io.)

## Wrap-up

Compare `app/src/` with `checkpoints/after-2-1/`.

Update `PROGRESS.md` (check off 2.1 with today's date).

SAY (under 80 words): inputs and results are objects so they can grow; the Workflow ID is a
business key; `REJECT_DUPLICATE` stops double bookings within the retention period. Next, lesson
2.2: making the Worker's output readable, and letting support look up a booking. Say "start
lesson 2.2".

STOP
