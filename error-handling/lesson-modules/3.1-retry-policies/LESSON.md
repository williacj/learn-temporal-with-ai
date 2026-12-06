# Lesson 3.1: Retry Policies

**Covers (Crafting an Error Handling Strategy):** What a Retry Policy is, the default policy, a
custom policy for one Activity, non-retryable error types set by the caller (hands-on exercise 2,
first part)
**Time:** about 25 minutes
**Starts from:** `checkpoints/after-2-2/`; all four processes running; payment service in `normal`.
**Ends at:** `checkpoints/after-3-1/`.

## Learning goals

By the end the learner can:
- Read a Retry Policy and predict the waits between attempts.
- Give one Activity its own policy.
- Choose between `nonRetryable` (the Activity decides) and `nonRetryableErrorTypes` (the caller
  decides).
- Say where a scheduled Activity's policy is kept, and what that means for a fix deployed while it
  retries.

---

## Step 0: State check (instructor)

Compare `app/src/` with `checkpoints/after-2-2/`. `npm test`: eight passing, one pending.
`curl -s localhost:4546/health` should report `"mode":"normal"`. Order numbers: 3101 to 3104, with
3105 to 3109 spare if a number gets used up (rule 16).

## Step 1: What a Retry Policy says

SAY: A **Retry Policy** tells the Temporal Service how to retry a failed Activity: wait
`initialInterval` before the second attempt, multiply the wait by `backoffCoefficient` each time,
never wait longer than `maximumInterval`, stop after `maximumAttempts` (0 means no limit), and
never retry errors whose type is in `nonRetryableErrorTypes`. With no policy at all, an Activity
gets the default: 1 second, times 2, up to 100 seconds, unlimited attempts. The app's
`proxyActivities` in `workflows.ts` sets 1 second, times 2, at most 10 seconds.

ASK: "With the app's policy, if the processor is down, how long are the waits between the first
eight attempts?"

STOP

(Seven waits: 1, 2, 4, 8, then 10, 10, 10 seconds, doubling until the 10-second cap. If they
answer with fewer waits but the right pattern, accept it.)

SAY (after the answer, in the same turn, one or two sentences): Activities are what get Retry
Policies. Workflow Executions get none by default, and that's usually right: a failed booking
should stay failed, not start over and charge again. Workflow Tasks (lesson 2.2) don't use a Retry
Policy at all.

End the turn there. Step 2 starts a new turn.

STOP

## Step 2: Watch it

EXPECT: the Worker prints a `WARN ... Activity failed` line for every attempt, and the client sits
waiting. Both are expected.

DO (learner): set `down`, then book:

```bash
curl -s -X POST "localhost:4546/mode?set=down"
npm run client -- Ada harbor 3101
```

Have them watch the payment service's terminal: a `503 charge delivery-order-3101 (mode down)`
line per attempt. After six or seven lines, ask them to read the gaps from the time stamps.

STOP

(Expect gaps of 1, 2, 4, 8, 10, 10, 10 seconds.)

DO (learner): `curl -s -X POST "localhost:4546/mode?set=normal"`. Within 10 seconds the next
attempt succeeds, and the booking completes after its 30-second wait.

## Step 3: A policy for the card processor alone

SAY: The processor's documentation (in this story) asks callers to back off gently: an eager
retrier gets rate-limited (the `busy` mode). Other Activities are fine as they are. So
`chargeCard` gets its own `proxyActivities` call with its own policy.

DO: in `app/src/workflows.ts`, take `chargeCard` out of the first `proxyActivities` call and add a
second one below it:

```typescript
// The card processor rate-limits callers that retry too eagerly, so charging backs off more gently.
const { chargeCard } = proxyActivities<typeof activities>({
  startToCloseTimeout: '5 seconds',
  retry: {
    initialInterval: '2 seconds',
    backoffCoefficient: 2,
    maximumInterval: '30 seconds',
  },
});
```

## Step 4: Who decides what not to retry?

SAY: Today `chargeCard` itself marks a decline `nonRetryable`: the Activity's author decides, for
every caller. The other way: the Activity just reports *what* happened (its `type`), and each
caller's Retry Policy lists the types *it* won't retry, in `nonRetryableErrorTypes`. Both are
legitimate. The payments team is about to share `chargeCard` with a second caller: a nightly job
that retries yesterday's failed invoices would rather keep trying a declined card for a while,
while the booking flow should stop at once. So the Activity reports the fact, and callers decide.

DO: in `app/src/activities.ts`, in `chargeCard`, delete the line `nonRetryable: true,` and change
the comment above the `throw` to
`// Report what happened as a type; each caller's Retry Policy decides whether to try again.`

DO (learner): `npm run typecheck`, restart the Worker.

ASK: "The new charge policy doesn't list any non-retryable types yet. Predict what a declined card
does now."

STOP

EXPECT: the client waits and doesn't return; the Worker logs a `WARN ... Activity failed` line per
attempt.

DO (learner):

```bash
CARD=card-0002 npm run client -- Bo harbor 3102
```

**Running**. The payment log shows `402 charge delivery-order-3102: card-0002 declined` again and
again: 2, 4, 8, and 16 seconds apart, then every 30 seconds. Leave the client waiting
in its terminal.

DO (learner), in another terminal: `temporal workflow describe --workflow-id delivery-order-3102`.
Under pending Activities: `Type chargeCard`, `Attempt` climbing, `MaximumAttempts 0`, and a
`LastFailure` with `"type":"CardDeclined"`. (`LastFailure` includes a stack trace.)

## Step 5: The caller's rule, and a running booking (REQUIRED)

DO: add the caller's rule to the charge policy's `retry` block:

```typescript
    // A declined or unknown card won't change by asking again: fail at once.
    nonRetryableErrorTypes: ['CardDeclined', 'UnknownCard'],
```

DO (learner): `npm run typecheck`, restart the Worker.

ASK (REQUIRED): "Booking 3102 is still retrying. Will it pick up the new rule and fail now?"

STOP

DO (learner): wait for the next decline line in the payment log (up to 30 seconds), then
`temporal workflow describe --workflow-id delivery-order-3102` again.

It keeps retrying: the attempt count is higher, `MaximumAttempts` still 0. SAY: the Retry Policy
was sent with the Activity when the Workflow scheduled it, and the Temporal Service runs the
retries from that copy. `temporal workflow show --workflow-id delivery-order-3102 --detailed`
shows it on event 11, `ActivityTaskScheduled`: `retryPolicy.initialInterval: 2s`,
`retryPolicy.maximumInterval: 30s`, and no `nonRetryableErrorTypes`. A restarted Worker changes
nothing for it, and with no time limit it would retry forever. Options belong to the scheduled
Activity, not to the Worker.

SAY (a separate short turn, two sentences): `maximumAttempts` would stop it, but capping attempts
rarely says what you mean (one good reason: a service that charges per call); a time limit, next
lesson, does. And `maximumAttempts: 1` doesn't make a charge safe, since a single attempt can
still time out after the money moved (lesson 3.3).

## Step 6: Clean up, and try the new rule

SAY: 3102 can't be saved, so terminate it, with a reason for whoever reads the history later.

DO (learner):

```bash
temporal workflow terminate --workflow-id delivery-order-3102 --reason "Declined card; retried under the old policy"
```

`Workflow terminated`. Point at the client terminal that was waiting on 3102: it now says
`Booking failed: Declined card; retried under the old policy`. A terminated Workflow also reaches
the client as a `WorkflowFailedError`, with the reason as its message.

ASK: "Same declined card, new booking 3103, under the new rule. Predict: how fast does it end,
and how many decline lines in the payment log?"

STOP

DO (learner): `CARD=card-0002 npm run client -- Bo harbor 3103`. `Booking failed: Bo's card was
declined` within a second, and a single decline in the payment log. In its history, event 11 now
lists `retryPolicy.nonRetryableErrorTypes[0]: CardDeclined` and `[1]: UnknownCard`.

Optional, if they want to see the gentler policy against `busy`:

```bash
curl -s -X POST "localhost:4546/mode?set=busy"
npm run client -- Ada harbor 3104
```

Expect four `429` lines (at 0, 2, 6, and 14 seconds), then the charge goes through at 30
seconds, the first attempt after the 20-second busy period ends, and the booking completes 30
seconds later. The app's general policy would have made five calls in the same 20 seconds.

## Step 7: Fix the tests

ASK: "Which existing test do you expect to fail now, and why?"

STOP

(The `chargeCard` Activity test asserts `nonRetryable === true`.) DO: in
`app/src/activities.test.ts`, in `describe('chargeCard', ...)`, two changes. Replace the test's
first line, `it('fails without retrying when the card is declined', async () => {`, with:

```typescript
  it('reports a declined card as type CardDeclined', async () => {
```

and, a few lines further down in the same test, replace `assert.strictEqual(err.nonRetryable, true);`
with the two lines below. (The `getQuote` test near the top of the file has the same assertion;
leave that one alone.) The rest of the test stays.

```typescript
      // Whether to retry is now the caller's decision (nonRetryableErrorTypes), not the Activity's.
      assert.strictEqual(err.nonRetryable, false);
```

And in `app/src/workflows.test.ts`, the declined test's `chargeCard` mock no longer marks the
failure non-retryable, so the Workflow's own Retry Policy is what stops it. In that test's `mocks`,
replace the whole `chargeCard` entry, all three lines: `chargeCard: sinon.stub().rejects(`, the
`ApplicationFailure.create({ ... nonRetryable: true }),` line, and the `),` line on its own that
closes it. Put these lines in its place (the other mocks stay):

```typescript
      chargeCard: sinon.stub().rejects(
        // Not marked non-retryable: the Workflow's Retry Policy for chargeCard must stop it.
        ApplicationFailure.create({ type: 'CardDeclined', message: 'Card card-0002 was declined' }),
      ),
```

DO (learner): `npm test`. Eight passing, one pending.

## Wrap-up

Compare `app/src/` with `checkpoints/after-3-1/` and check the payment mode is `normal` (`busy`
ends by itself after 20 seconds), both silently: fix any difference before the wrap-up, and don't
report a match.

Update `PROGRESS.md` (check off 3.1 with today's date).

SAY (under 80 words): a Retry Policy sets the waits and the stopping rules; each Activity can have
its own; `nonRetryableErrorTypes` lets each caller decide; and a scheduled Activity keeps the
policy it was scheduled with. Next, lesson 3.2: putting a time limit on trying. Say "start lesson
3.2".

STOP
