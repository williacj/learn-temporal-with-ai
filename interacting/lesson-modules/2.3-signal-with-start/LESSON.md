# Lesson 2.3: Business Accounts

**Covers (Interacting with Workflows):** Signal-With-Start, the entity Workflow pattern, a queue of
Signals carried across Continue-As-New
**Time:** about 30 minutes (the longest Signals lesson)
**Starts from:** `checkpoints/after-2-2/`; dev server, courier service, and Worker running.
**Ends at:** `checkpoints/after-2-3/`.

## Learning goals

By the end the learner can:
- Explain the entity Workflow pattern: one long-lived Workflow per thing.
- Use Signal-With-Start to signal a Workflow whether or not it is already running.
- Say what Continue-As-New keeps and what it drops, and carry pending Signals across it.

---

## Step 0: State check (instructor)

Compare `app/src/` with `checkpoints/after-2-2/`. `bookDelivery` doesn't change in this lesson,
so running bookings can stay.

## Step 1: The request

SAY: Finance: business customers like Harbor Bakery want one running tab per account, not a card
charge per parcel. The idea: one Workflow per account, ID `account-<name>`, living as long as the
account and adding up charges sent to it as Signals. That's the **entity Workflow** pattern.
(Keep this first message under 150 words with the state-check line; split it if needed.)

ASK: "Finance's tool wants to add a charge to Harbor Bakery's tab. Sometimes the tab is already
running, sometimes it isn't open yet. With what you know so far, how would the tool handle both
cases?"

STOP

SAY (briefly confirm their idea first, in a sentence): "try to signal; if not found, start it,
then signal" works, but two tools can race. **Signal-With-Start** does it in one atomic call: if
a Workflow with that ID is running, signal it; if not, start it with the Signal as its first
message. It's available from a client and the CLI, not from inside a Workflow.

ASK: "With Signal-With-Start, what happens if two finance tools charge a tab that isn't open yet,
at the same moment?"

STOP

(One call starts the tab with its charge; the other signals the running tab. One tab, two charges.)

## Step 2: Continue-As-New, in one turn

SAY: A tab could live for years and receive thousands of Signals, but one run's Event History
can't grow forever (102 lesson 3.1 covered the limits; newcomers: there are limits on events and
size per run). **Continue-As-New** ends the current run and starts a fresh one with the same
Workflow ID, a new, empty history, and new input. Whatever isn't in that input is gone. The SDK
also offers `workflowInfo().continueAsNewSuggested`, which turns true when the history is
getting large.

ASK: "So for a tab, what must go into the new run's input?"

STOP

(At least the running total and the number of charges.)

## Step 3a: The types and the Signal

SAY: Write the simple version and see what it loses. Charges come in as Signals; the handler only
puts them on a queue, and a loop in the main code adds them up. To make Continue-As-New visible,
each run handles 3 charges, then continues as new. First, two small edits.

1. `shared.ts`:

```typescript
// One charge on a business account's tab (lesson 2.3). price looks like "$8.00".
export interface Charge {
  orderNumber: string;
  price: string;
}

// Everything an account tab needs to carry into its next run (lesson 2.3).
export interface TabState {
  account: string;
  totalCents: number;
  charges: number;
  // Charges received but not yet added up.
  pending: Charge[];
}
```

2. `messages.ts` (import `Charge` as a type too):

```typescript
// Signal: add a delivery to a business account's tab (lesson 2.3).
export const addChargeSignal = defineSignal<[Charge]>('addCharge');
```

ASK: "`TabState` has a `pending` list. Why would a tab's state need charges it hasn't added up
yet?"

STOP

## Step 3b: The tab Workflow (with a gap)

3. `workflows.ts`: import `allHandlersFinished` and `continueAsNew`, `addChargeSignal`, and
`TabState` (as a type). At the end of the file, the whole tab, as in
`checkpoints/after-2-3/workflows.ts` **except for one thing**: the `continueAsNew` call passes an
empty queue, `pending: []`, instead of `pending`. Its heart:

```typescript
const CHARGES_PER_RUN = 3; // small on purpose; in production you'd rely on continueAsNewSuggested

export async function accountTab(state: TabState): Promise<void> {
  const pending = [...state.pending];
  let { totalCents, charges } = state;
  setHandler(addChargeSignal, (charge) => {
    pending.push(charge);
  });

  let chargesThisRun = 0;
  while (chargesThisRun < CHARGES_PER_RUN && !workflowInfo().continueAsNewSuggested) {
    await condition(() => pending.length > 0);
    const charge = pending.shift()!;
    totalCents += toCents(charge.price);
    charges += 1;
    chargesThisRun += 1;
    log.info('Charge added', { orderNumber: charge.orderNumber, price: charge.price, total: formatCents(totalCents) });
  }

  await condition(allHandlersFinished);
  log.info('Continuing as new', { charges, total: formatCents(totalCents), waiting: pending.length });
  await continueAsNew<typeof accountTab>({ account: state.account, totalCents, charges, pending: [] });
}
```

plus the two small helpers `toCents` and `formatCents` from the checkpoint (plain arithmetic is
deterministic, so it can live in Workflow code).

SAY: `allHandlersFinished` matters for handlers that `await`; ours don't, but waiting for it
before continuing as new is the habit to build. If TypeScript is new: `typeof accountTab` tells
`continueAsNew` which Workflow's input type to check.

ASK: "Tell me when it's in, and I'll read the file."

STOP

## Step 3c: Finance's tool

DO (learner): copy `checkpoints/after-2-3/charge.ts` to `src/charge.ts` (finance's tool), and read its core
together:

```typescript
    const handle = await client.workflow.signalWithStart(accountTab, {
      workflowId: `account-${account}`,
      taskQueue: TASK_QUEUE,
      args: [{ account, totalCents: 0, charges: 0, pending: [] }],
      signal: addChargeSignal,
      signalArgs: [charge],
    });
```

It sends one Signal-With-Start per charge, in order. Prices are typed without the `$` (the shell
would swallow `$8`); it stores `$8.00`.

DO (learner): `npm run typecheck`, then restart the Worker.

STOP

## Step 4: Open Harbor Bakery's tab

ASK: "You'll run `charge` twice for `harbor-bakery`. How many `accountTab` executions will exist
afterward?"

STOP

DO (learner):

```bash
npm run charge -- harbor-bakery 62301 8.00
npm run charge -- harbor-bakery 62302 11.50
temporal workflow list --query 'WorkflowType = "accountTab"'
```

They print `Charged $8.00 for order 62301 to account-harbor-bakery` and
`Charged $11.50 for order 62302 to account-harbor-bakery`. The Worker logs
`Charge added (orderNumber=62301 price=$8.00 total=$8.00)` and then `... total=$19.50`. The list
shows one `accountTab`, Running: the first call started it, the second signaled it. Leave this tab
alone for the rest of the course; lesson 2.4 needs it.

SAY: The CLI can do the same with `temporal workflow signal-with-start` (with `--type`,
`--input`, `--signal-name`, `--signal-input`); it's in `CHEATSHEET.md`.

STOP

## Step 5: Lose a charge on purpose

SAY: A recipe that makes the gap show every time, on a scratch account so Harbor Bakery's tab
stays right.

DO (learner): stop the Worker (Ctrl+C). Then send four charges to a new account:

```bash
npm run charge -- test-cafe 62311 2.00 62312 3.00 62313 4.00 62314 5.00
```

All four succeed, with no Worker running.

ASK: "Signal-With-Start worked with no Worker at all. Why? And predict: when you start the Worker,
what total will the Worker log, and in how many 'Charge added' lines?"

STOP

SAY: The Temporal Service recorded the start and all four Signals; the Worker only has to read the
history later. Now start the Worker (`npm run worker`).

The Worker logs three `Charge added` lines (total `$9.00`), then
`Continuing as new (charges=3 total=$9.00 waiting=1)`, and nothing for order 62314.

DO (learner):

```bash
temporal workflow list --query 'WorkflowId = "account-test-cafe"'
```

Two runs: one `ContinuedAsNew`, one `Running`. The table shows no run IDs; to get the first run's,
the learner runs this and copies the `runId` under `execution` (the first one printed):

```bash
temporal workflow list --query 'WorkflowId = "account-test-cafe" AND ExecutionStatus = "ContinuedAsNew"' --output json
```

Then `temporal workflow show --workflow-id account-test-cafe --run-id <that runId>` shows four
`WorkflowExecutionSignaled` events in the first run, then `WorkflowExecutionContinuedAsNew`.

EXPECT: `show` with `--run-id` follows the chain: after the first run's events, it prints the next
run's events, numbered from 1 again. Only the first block is the old run.

ASK: "Where did the fourth charge go?"

STOP

SAY: The first run received it (it's in that run's history) and had it on its queue
(`waiting=1`), but continued as new with an empty queue. The new run starts from its input, so
62314 is gone. Here that was one charge; in general this recipe loses whatever is still queued
when a run continues as new.

## Step 6: Carry the queue

DO: in `workflows.ts`, change `pending: []` in the `continueAsNew` call to `pending`, with a
comment:

```typescript
  // Carry the charges still waiting: anything not in the new run's input is gone.
  await continueAsNew<typeof accountTab>({ account: state.account, totalCents, charges, pending });
```

DO (learner): `npm run typecheck`, and restart the Worker.

ASK: "Same recipe on a fresh account, `test-deli`. What will the Worker's last lines say now?"

STOP

DO (learner): stop the Worker, run

```bash
npm run charge -- test-deli 62321 2.00 62322 3.00 62323 4.00 62324 5.00
```

and start the Worker.

The Worker logs `Continuing as new (... waiting=1)`, then
`Charge added (orderNumber=62324 price=$5.00 total=$14.00)` from the new run.

SAY: The queue is state like the total, so it has to travel in the input too.

STOP

## Step 7: The test

ASK: "Will `npm test` still pass now?"

STOP

DO (learner): `npm test`: `6 passing`, `1 pending`. Nothing tests the tab yet.

DO: copy the `accountTab` test from `checkpoints/after-2-3/workflows.test.ts` (in **You drive**
mode, copy the file; two turns, as `AGENTS.md` says). What's new: it sends four charges with
Signal-With-Start before any Worker runs, as in the `test-cafe` recipe, waits until the first run has continued as new, and reads the
new run's input from the first event of its history: total 900 cents, 3 charges, and order 4 still
pending.

EXPECT: the new test's Worker runs only Workflows, so the output gains a line
`[WARN] No activities registered, not polling for activity tasks`. Harmless; it stays for the
rest of the course.

DO (learner): `npm test`: `7 passing`, `1 pending`.

ASK: "If someone changed `pending` back to `pending: []`, what would this test do?"

STOP

(Fail, with a deep-equal assertion error: the new run's `pending` would be empty instead of
holding order 4.)

## Wrap-up

Compare `app/src/` with `checkpoints/after-2-3/`. The `test-cafe` and `test-deli` tabs can stay.
Do this silently: mention it only if something differs, and fix that before the wrap-up
message.

Update `PROGRESS.md` (check off 2.3 with today's date).
Don't mention either in the wrap-up message.

SAY (under 80 words): Signal-With-Start signals a Workflow or starts it, atomically; an entity
Workflow lives as long as its thing; Continue-As-New keeps only its input, so the queue goes too.
Next, lesson 2.4: each delivered account booking puts itself on its tab, a Signal from one
Workflow to another. Say "start lesson 2.4".

STOP
