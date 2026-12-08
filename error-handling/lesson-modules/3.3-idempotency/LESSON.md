# Lesson 3.3: Charged Twice: Idempotency

**Covers (Crafting an Error Handling Strategy):** Idempotence and at-least-once Activities,
idempotency keys from Activity info, how much to put in one Activity, resetting a Workflow
Execution
**Time:** about 15 minutes
**Starts from:** `checkpoints/after-3-2/`; all four processes running; payment service in `normal`.
**Ends at:** `checkpoints/after-3-3/`.

## Learning goals

By the end the learner can:
- Explain why a retried charge charged again, and how an idempotency key stops it.
- Build a key from `activityInfo()` that is the same for every attempt of one call and different
  for every other call, and say why it uses the run ID.
- Keep a step that moves money in its own Activity.
- Reset a Workflow to re-run the steps after a chosen point, and predict what that does to a key.

---

## Step 0: State check (instructor)

Compare `app/src/` with `checkpoints/after-3-2/`. `npm test`: eight passing, one pending.
`curl -s localhost:4546/health` should report `"mode":"normal"`. Order number: 3351. (Not 3301:
Temporal 102 used 3301 to 3304.)

## Step 1: Why it charged four times

SAY: In 3.2, each attempt of `chargeCard` sent a brand-new charge request. The processor had no
way to tell "the same charge, asked again" from "another charge". The fix used by real card
processors: the caller sends an **idempotency key** with each request, and the processor charges
once per key; a repeat with a known key gets the original charge back. This processor supports
an `Idempotency-Key` header.

ASK: "What should the key be the same for, and what should it be different for?"

STOP

(The same for every attempt of one `chargeCard` call; different for every other call, including
another booking and another charge in the same booking. Don't answer at length here: confirm or
correct in one sentence at the start of Step 2's SAY.)

## Step 2: Where the key comes from

SAY: Inside an Activity, `activityInfo()` (from `@temporalio/activity`) describes the current
attempt. Three useful fields, shown as a code block:

```
attempt              1, 2, 3, ...  (changes on every retry)
activityId           "1", "2", ... in the order the Workflow scheduled them; chargeCard is "2"
workflowExecution    { workflowId, runId } of the Workflow run that called it
```

Every attempt of one call shares the `activityId` and the `runId`; `attempt` changes.

ASK: "So which of those make the key?"

STOP

DO: in `app/src/activities.ts`, add `activityInfo` to the import from `@temporalio/activity`.
In `chargeCard`, replace the `Charging card` log line with:

```typescript
  // The same for every attempt of this call, and different for every other call: this run of the
  // Workflow, plus this Activity's ID within the run. The processor charges once per key.
  const info = activityInfo();
  const idempotencyKey = `${info.workflowExecution?.runId}-${info.activityId}`;
  log.info('Charging card', { card: request.card, amountCents, idempotencyKey });
```

and send it with the request: in the `fetch` options, replace the line
`headers: { 'content-type': 'application/json' },` with:

```typescript
    headers: { 'content-type': 'application/json', 'Idempotency-Key': idempotencyKey },
```

SAY: `workflowExecution` is optional in the SDK's type (an Activity can also be started on its own,
outside any Workflow), hence `?.`. If they've seen a snippet using `info.workflowRunId`: that field
doesn't exist in this SDK version; `workflowExecution.runId` is the one.

## Step 3: Why the run ID, not the Workflow ID?

ASK: "Booking IDs here are never reused (`REJECT_DUPLICATE`). Would `workflowId` plus
`activityId` have worked just as well?"

STOP

SAY: For this app's retries, yes. The run ID is the general recipe because Activity IDs start
again at "1" in every new *run* of the same Workflow ID: after Continue-As-New, a Workflow retry,
a reset (later in this lesson), or a reused Workflow ID in apps that allow it (the default reuse
policy does). With the Workflow ID, "activity 2" of a new run could match a different call from
an earlier run. The run ID makes the key mean "this call, in this run". Another good option: when
the business already has a name for the operation (the order plus "charge"), use that. It then
also blocks a deliberate second charge in a later run, which is sometimes exactly right.

## Step 4: Slow mode again

DO (learner): `npm run typecheck`, restart the Worker.

ASK: "Same experiment as 3203: `slow` mode, `card-1111`. Predict how 3351 ends and how many
charges."

STOP

EXPECT: as in 3.2, a late `Card charged (chargeId=... replayed=false)` line from the first,
timed-out attempt shows up after the second attempt has already finished. It's the reply nobody
waits for any more.

DO (learner):

```bash
curl -s -X POST "localhost:4546/mode?set=slow"
npm run client -- Ada harbor 3351
```

The booking **completes**, about 38 seconds later (7 seconds to the second attempt, then the
30-second wait). The payment log: one `200 charge delivery-order-3351: ch_<n> ... (key
<run ID>-2); replying in 8s`, then on the retry `replayed ch_<n> for key ...-2 (no new charge)`,
which answers at once. The Worker logs two `Charging card` lines with the same key, then
`Card charged (... replayed=true)`.

DO (learner): `curl -s -X POST "localhost:4546/mode?set=normal"`, then
`curl -s "localhost:4546/charges?reference=delivery-order-3351"`: one charge.

SAY: The Activity still ran twice; at-least-once didn't change. What changed is that running it
twice now has the effect of running it once.

## Step 5: How much goes in one Activity

ASK: "When an Activity is retried, the whole function runs again from the top. Suppose `chargeCard`
also wrote the receipt, and the receipt write failed. What would each retry do?"

STOP

SAY: Each retry would go back through the charge (with the key, a replay; without it, another
charge). So keep a step that moves money in an Activity of its own. That's why `chargeCard` and
`writeReceipt` are separate Activities, and why `writeReceipt` overwrites one file per booking
(safe to repeat on its own).

## Step 6: A test that the key works

This step is three edits (the imports, `newEnv`, the new test). Give the first two in one turn;
when the learner has made them, give the test and the SAY below in the next turn. Count the edits
correctly when you announce them.

DO: in `app/src/activities.test.ts`, make `newEnv` accept Activity info. Replace the import line
`import { ApplicationFailure } from '@temporalio/activity';` with the first line below, and add
the second line after `import assert from 'node:assert';` (the other imports stay):

```typescript
import { ApplicationFailure, type Info } from '@temporalio/activity';
import { randomUUID } from 'node:crypto';
```

and replace the line that starts `const newEnv = () =>` with:

```typescript
const newEnv = (info?: Partial<Info>) => new MockActivityEnvironment(info, { logger: new DefaultLogger('ERROR') });
```

and add inside `describe('chargeCard', ...)`:

```typescript
  it('charges once when an attempt is repeated', async () => {
    // Two attempts of the same call: same run, same Activity ID, different attempt numbers.
    const workflowExecution = { workflowId: 'test-idempotency', runId: randomUUID() };
    const request = { reference: 'test-idempotency', customer: 'Ada', card: 'card-1111', price: '$8.00' };
    const first = await newEnv({ workflowExecution, activityId: '2', attempt: 1 }).run(chargeCard, request);
    const second = await newEnv({ workflowExecution, activityId: '2', attempt: 2 }).run(chargeCard, request);
    assert.strictEqual(second.id, first.id);
    assert.strictEqual(second.replayed, true);
  });
```

SAY: a fresh random run ID each time, so the test doesn't match charges from earlier test runs.
(The payment service must be in `normal` mode, or the test times out.)

DO (learner): `npm test`. Nine passing, one pending.

## Step 7: Reset, as recovery (REQUIRED)

Catch-up branch: `temporal workflow reset` starts a new run of a Workflow from a chosen Workflow
Task in its history: everything up to that point is copied and replayed (no Activity in it runs
again), everything after is discarded and done again by the current code. The old run is closed
(terminated, if it was still running). You reset to the end of a Workflow Task, its
`WorkflowTaskCompleted` event, not to an Activity event; the server refuses a `WorkflowTaskScheduled`
event ("must be at the boundary"). If `PROGRESS.md` says they took 102 here, they did this in 102's
lesson 3.3; two sentences are enough, and the second is the `WorkflowTaskCompleted` rule.

SAY: The scenario: "The receipt for 3351 had a wrong line. The fix is deployed. Run the steps
after the charge again, without charging again."

ASK: "Look at `temporal workflow show --workflow-id delivery-order-3351`. Find `chargeCard`'s
`ActivityTaskCompleted`. Which event ID would you reset to?"

STOP

(The `WorkflowTaskCompleted` right after it: event 16 in testing, after
`ActivityTaskCompleted` at 13 and the Workflow Task at 14 to 16. If theirs differs, use theirs.)

ASK: "Predict: will the reset charge the card again? Will the receipt be written again?"

STOP

DO (learner):

```bash
temporal workflow reset --workflow-id delivery-order-3351 --event-id 16 --reason "Receipt had a wrong line; fix deployed"
```

It prints `Resetting workflow delivery-order-3351 to event ID 16`. The payment log stays quiet:
no new charge, because the charge's result is in the copied part of the history. The Worker logs
`Payment taken` (that Workflow code runs again, reading the same result) and `Receipt written`;
the receipt file is rewritten; 30 seconds later the follow-up goes out again.

DO (learner): `temporal workflow list --query 'WorkflowId="delivery-order-3351"'`. Two rows: the
new run (Running, until its 30 seconds are up) and the original (Completed).

DO (learner, REQUIRED): `temporal workflow show --workflow-id delivery-order-3351 --detailed`
(with no run ID it shows the newest run).

ASK (REQUIRED): "Where in this new run's history can you see that it came from a reset, and why?"

STOP

(After the copied events comes a `WorkflowTaskFailed` whose cause is
`WORKFLOW_TASK_FAILED_CAUSE_RESET_WORKFLOW` and which records their reason; the CLI adds their user
name in front. That's how someone reading the history later knows what happened and why. Then
mention, in one sentence, that `--type` is a shortcut for common reset points, such as
`--type LastWorkflowTask`.)

## Step 8: What if you'd reset to before the charge?

ASK: "Suppose you had reset 3351 to the Workflow Task *before* `chargeCard` was scheduled. The new
run calls `chargeCard` again, with the same `activityId` (2). One charge or two?"

STOP

SAY: Two. The new run has a new run ID, so the key is new, and the processor charges again. It's
what the key was built to mean: it protects retries within one run, and a reset is a deliberate
new run. So choose a reset point by what the steps after it would repeat. (A business key like
"order plus charge" would have blocked it; that's the trade-off from Step 3.)

## Wrap-up

Compare `app/src/` with `checkpoints/after-3-3/` and check the payment mode is `normal`, both
silently: fix any difference before the wrap-up, and don't report a match.

Update `PROGRESS.md` (check off 3.3 with today's date).

SAY (under 80 words): retries are only safe when the step is idempotent; a key from the run ID and
Activity ID makes every attempt of one call count once, and a reset starts a new run, so choose
its point with care. Next, lesson 3.4: a long step, a crashed Worker, and heartbeats. Say "start
lesson 3.4".

STOP
