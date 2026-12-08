# Lesson 3.3: The Whole Picture

**Covers (Temporal 101):** Chapter 9 example and code walkthrough, Hands-on exercise 4 (final)
**Time:** about 15 minutes
**Starts from:** `checkpoints/after-3-2/`; dev server, Worker, and courier service running.
**Ends at:** `checkpoints/after-3-3/`, the finished app.

## Learning goals

By the end the learner can:
- Add a second Activity to a Workflow on their own, with little help.
- Explain why an Activity should be safe to run more than once.
- Trace one booking from client to result through every file and every history event.
- Explain replay step by step.

---

## Step 0: State check (instructor)

Compare `app/src/` with `checkpoints/after-3-2/`. Confirm the courier service is up.

## Step 1: Exercise 4: receipts (learner-led)

SAY: Final feature: Parcel Pigeon needs a receipt file for every confirmed booking, in
`app/receipts/<workflow ID>.txt`. This time they do more of the design. Give them the spec and let
them try before showing code:

- A new Activity, `writeReceipt(workflowId, customer, confirmation)`, that writes a short text
  receipt and returns the file path.
- `bookDelivery` currently returns the confirmation string directly. Store that string in a
  `const confirmation` first, pass it to `writeReceipt`, then `return confirmation`. (Don't tell
  them to "leave `return confirmation;`": that line doesn't exist yet in their code.)
- Hints: `mkdir` and `writeFile` from `node:fs/promises`. The Workflow can get its own ID from
  `workflowInfo().workflowId`, imported from `@temporalio/workflow`.

ASK: "Before you write anything: which file does `writeReceipt` go in, what has to change in
`workflows.ts`, and does `worker.ts` need to change?"

STOP

Answer: `activities.ts`; add `writeReceipt` to the `proxyActivities` destructuring and call it;
`worker.ts` doesn't change, because it already registers everything exported from `activities.ts`.

DO (learner): implement it. In **I drive** mode, ask them to describe the code first, then write it.

ASK: "Tell me when you'd like me to review it."

STOP

Review against `checkpoints/after-3-3/`. The reference:

```typescript
// activities.ts (add to the imports and the end of the file)
import { mkdir, writeFile } from 'node:fs/promises';

export async function writeReceipt(workflowId: string, customer: string, confirmation: string): Promise<string> {
  await mkdir('receipts', { recursive: true });
  const path = `receipts/${workflowId}.txt`;
  // Overwriting the same file makes this safe to run twice, which can happen on a retry.
  await writeFile(
    path,
    ['PARCEL PIGEON RECEIPT', `Customer: ${customer}`, confirmation, `Workflow ID: ${workflowId}`, ''].join('\n'),
  );
  return path;
}
```

```typescript
// workflows.ts (changed parts)
import { proxyActivities, workflowInfo } from '@temporalio/workflow';
// ...
const { getQuote, writeReceipt } = proxyActivities<typeof activities>({ /* same options */ });
// ...
export async function bookDelivery(request: DeliveryRequest): Promise<string> {
  const quote = await getQuote(request.zone);
  const confirmation = `${request.customer}, your parcel to ${quote.zone} costs ${quote.price} and arrives in about ${quote.eta}.`;
  await writeReceipt(workflowInfo().workflowId, request.customer, confirmation);
  return confirmation;
}
```

Their version can differ. What matters: the file I/O is in an Activity, the Workflow passes in
what the Activity needs, and the Worker is restarted.

DO (learner): restart the Worker, run `npm run client -- Ada harbor`, and open the new file in
`app/receipts/`.

## Step 2: Safe to repeat

ASK: "Lesson 3.2 said an Activity might run twice: it finishes its work, then the Worker dies
before reporting success. What would happen with this receipt if that occurred? What if, instead,
it had sent an email?"

STOP

SAY: The receipt is fine: the second run overwrites the same file with the same contents, because
the file name comes from the Workflow ID. That property is **idempotency**. Writing a file by a
stable name is idempotent; sending an email or charging a card isn't, unless you pass the external
system a stable key (many payment APIs accept an idempotency key for exactly this reason; the
Workflow ID makes a good one).

## Step 3: Walk one booking end to end

SAY: Now the payoff. Trace a single `npm run client -- Ada harbor` through the whole system. Go one
stage at a time and ask the learner to say what happens next before you do. Have them open their
most recent booking's Event History alongside, in the Web UI or with
`temporal workflow show --workflow-id <ID>`, before you refer to any event in it.

Accuracy note: in lesson 3.2 the learner saw Activities *retried after failing*. They did not see
an Activity run twice after succeeding; that's the hypothetical in Step 2 above. Eve's `getQuote`
attempts failed with `fetch failed` (the courier was down); they didn't time out.

```
client.ts       client.workflow.start(bookDelivery, {args:[{customer:'Ada', zone:'harbor'}]})
   │                                                  → WorkflowExecutionStarted (input saved)
Service         puts a Workflow Task on "parcel-pigeon" → WorkflowTaskScheduled
Worker          picks it up                            → WorkflowTaskStarted
  workflows.ts  bookDelivery runs until await getQuote → WorkflowTaskCompleted
                (asks to schedule getQuote)            → ActivityTaskScheduled
Worker          runs getQuote → courier service HTTP   → ActivityTaskStarted, ActivityTaskCompleted (quote saved)
Service         new Workflow Task                      → WorkflowTaskScheduled / Started
  workflows.ts  resumes with the quote, builds the confirmation,
                runs until await writeReceipt          → WorkflowTaskCompleted, ActivityTaskScheduled
Worker          runs writeReceipt → writes the file    → ActivityTaskStarted, ActivityTaskCompleted
Service         new Workflow Task                      → WorkflowTaskScheduled / Started
  workflows.ts  returns the confirmation               → WorkflowTaskCompleted
                                                       → WorkflowExecutionCompleted (result saved)
client.ts       handle.result() resolves → prints the confirmation
```

Point out the lines marked "asks to schedule getQuote" and "returns the confirmation": at those
moments the Worker sends the Service **Commands** ("schedule this Activity," "complete the
Workflow"), and the Service records what happened as Events. Commands are how Workflow code's
decisions reach the Service.

Pause at each `await` and ask: "What does the Worker do at this point: keep the function waiting in
memory, or something else?" (Answer: it may keep it in its cache as an optimization, but it doesn't
*have to*. Everything needed to rebuild it is in the history.)

## Step 4: Replay, step by step

SAY: Use the crash from lesson 3.2 to explain replay concretely. Suppose the Worker crashes right
after `getQuote` completed, before `writeReceipt` was scheduled. A fresh Worker gets the next
Workflow Task and:

1. Calls `bookDelivery` again from the top, with the original input from the history.
2. Reaches `await getQuote('harbor')`. The SDK sees the history already has a completed `getQuote`
   for this step, so it **doesn't** schedule it again: it returns the recorded quote immediately.
   The courier service is not called.
3. Builds the same confirmation (same input, same quote, so same string).
4. Reaches `await writeReceipt(...)`. No record of it in the history, so this is new work: schedule it.

ASK: "Does that match what you saw when Eve's booking recovered in lesson 3.2?"

STOP

ASK (next turn): "Suppose a booking is waiting on `getQuote` when you deploy a version of `bookDelivery` that
calls `writeReceipt` *first*. Why would replay break for that booking?"

STOP

Answer: replaying with the new code, the first thing the Workflow asks for is `writeReceipt`, but
the history says the first thing it asked for was `getQuote`. The new code makes different
decisions than the run it's replaying, so the Worker reports a non-determinism error rather than
guess (lesson 2.4's warning). That's why Workflow code must be deterministic.

SAY: This is also why the TypeScript sandbox controls what Workflow code can touch. It leaves out
`fetch` entirely, and it replaces `Math.random()` and `Date` with deterministic versions: random
numbers come from a seed Temporal derives for each Workflow run, and `Date.now()` returns the time recorded for
the current Workflow Task, not the wall clock. So in TypeScript those two are safe in Workflow
code; in some other SDKs you must use Temporal's API for them instead.

## Step 5: The finished app

Show the file map from `CHEATSHEET.md` ("The shape of the app") and ask the learner to say in one
sentence what each file is responsible for.

STOP

Fill any gaps.

## Wrap-up

Update `PROGRESS.md`.

SAY: The build is done. The last lesson is a short review and where to go from here. Type
"start lesson 3.4".

STOP
