# Lesson 3.2: Timeouts

**Covers (Crafting an Error Handling Strategy):** What timeouts are for; Activity timeouts
(start-to-close, schedule-to-close, schedule-to-start); Workflow timeouts (execution, run, task)
and why they're rarely wanted; limiting retries by time, not attempts
**Time:** about 25 minutes
**Starts from:** `checkpoints/after-3-1/`; all four processes running; payment service in `normal`.
**Ends at:** `checkpoints/after-3-2/`.

## Learning goals

By the end the learner can:
- Say what each Activity timeout measures, and which one is required.
- Put an overall time limit on an Activity's retries, and read how it ended in the history.
- Say what happens (and what doesn't) when a Workflow Execution times out.
- Explain how a timeout can lead to a step being done twice.

---

## Step 0: State check (instructor)

Compare `app/src/` with `checkpoints/after-3-1/`. `npm test`: eight passing, one pending.
`curl -s localhost:4546/health` should report `"mode":"normal"`. Order numbers: 3201, 3202, 3203.

## Step 1: Finance's rule

SAY: Finance: "When the processor is down for a long time, stop trying and tell us; don't leave a
customer waiting forever." Lesson 3.1 showed `chargeCard` would retry for as long as the outage
lasts.

ASK: "Why would Finance want a time limit here rather than a maximum number of attempts?"

STOP

(A time limit means the same thing however the retries are spaced: "give up after 30 seconds" is
what Finance actually cares about. Confirm in a sentence and end the turn there; the SAY below
starts a new turn.)

STOP

SAY: An Activity Task goes through states: **Scheduled** (waiting in the Task Queue), **Started**
(a Worker is running it), then Completed, Failed, Canceled, or Timed Out. Three timeouts measure
pieces of that:
- **Start-to-close**: one attempt, from Started to its end. The app has 5 seconds. If the Worker
  dies, this is how the Service finds out.
- **Schedule-to-close**: the whole Activity, from first Scheduled to final result, retries
  included. Your "stop trying" limit.
- **Schedule-to-start**: time spent waiting in the queue for a Worker; not retried, and not used
  here.

At least one of start-to-close and schedule-to-close must be set; setting start-to-close is
strongly recommended, because only it limits a single attempt.

ASK: "Which of the three would you set to make `chargeCard` give up after 30 seconds of trying?"

STOP

(Schedule-to-close.)

## Step 2: Add the limit

DO: in `app/src/workflows.ts`, in the `chargeCard` options, add the limit (in real life this
would be minutes):

```typescript
  startToCloseTimeout: '5 seconds', // one attempt
  // All attempts together, retries included: then give up and fail the booking. (Minutes, in real life.)
  scheduleToCloseTimeout: '30 seconds',
```

DO (learner): `npm run typecheck`, restart the Worker.

ASK: "With `down` set, attempts come 2, 4, 8, 16 seconds apart. Predict: when does booking 3201
fail?"

STOP

EXPECT: `WARN ... Activity failed` lines from the Worker, one per attempt, then a
`Workflow failed` line.

DO (learner):

```bash
curl -s -X POST "localhost:4546/mode?set=down"
npm run client -- Ada harbor 3201
```

After about **15 seconds**, not 30: `Booking failed: Payment service returned HTTP 503`. The
payment log shows four attempts, at about 0, 2, 6, and 14 seconds.

ASK: "Why 15 and not 30?"

STOP

SAY: The next attempt would have *started* at 30 seconds, the deadline itself, so the Service gave
up instead of scheduling it. An attempt that can start before the deadline still runs, even if it
can't finish (Step 4 shows that).

DO (learner): `temporal workflow show --workflow-id delivery-order-3201 --detailed`. In event 17,
`WorkflowExecutionFailed`: `failure.activityFailureInfo.retryState: RETRY_STATE_TIMEOUT`, and the
cause is the last attempt's error (`Payment service returned HTTP 503`). `retryState` is the field
that says *why* retrying stopped: time ran out. (Event 17 also has a top-level `retryState:
RETRY_STATE_RETRY_POLICY_NOT_SET`. That one is about the Workflow, which has no Retry Policy of
its own; the Activity's is the one inside `failure.activityFailureInfo`.)

DO (learner): `curl -s -X POST "localhost:4546/mode?set=normal"`.

## Step 3: Workflow timeouts

SAY: Workflows have timeouts too, set when they start: **execution timeout** (the whole Workflow
Execution, across retries and Continue-As-New), **run timeout** (one run), and **task timeout**
(one Workflow Task; default 10 seconds, rarely changed). They exist, but you rarely want the first
two. Try one to see why.

ASK: "You'll start a normal booking with a 15-second execution timeout. It charges, writes the
receipt, then waits 30 seconds for the follow-up. Predict its status, and what code runs when the
time is up."

STOP

DO (learner):

```bash
temporal workflow start --type bookDelivery --task-queue parcel-pigeon --workflow-id delivery-order-3202 --input '{"customer":"Ada","zone":"harbor","card":"card-1111"}' --execution-timeout 15s
```

After 15 seconds, `temporal workflow list` shows it **TimedOut**. The history ends in
`WorkflowExecutionTimedOut`. The Worker printed nothing at that moment, and no follow-up was sent.

ASK: "The card was charged. Did anything refund it or tell anyone?"

STOP

SAY: No: when a Workflow times out, none of its code runs. No `catch`, no cleanup, no message.
That's why a business deadline is better written in the Workflow itself (a Timer with `sleep`,
racing the work) where your code decides what happens; Workflow timeouts are a blunt backstop.

(Instructor note, not for the learner unless they ask: an execution timeout also caps an
Activity's retries at the Workflow's remaining time; verified while building the course.)

## Step 4: The lost reply (REQUIRED for 3.3)

SAY: Back to lesson 1.2's lost reply. `slow` mode makes the processor record the charge, then
take 8 seconds to answer. `chargeCard`'s start-to-close is 5 seconds.

ASK: "Booking 3203 with `card-1111` in `slow` mode. Predict: how does it end, and how many charges
end up in the ledger?"

STOP

EXPECT: some Worker lines will look wrong: `Card charged (chargeId=...)` lines for attempts the
Service has already given up on (each arrives 8 seconds after its attempt started, the last one
after the booking has failed), and later one or more WARNs from the SDK's core: `Activity not found on
completion. This may happen if the activity has already been cancelled but completed anyway.`
Those are late replies with nowhere to go.

DO (learner):

```bash
curl -s -X POST "localhost:4546/mode?set=slow"
npm run client -- Ada harbor 3203
```

About 31 seconds later: `Booking failed: Not enough time to schedule next retry before activity
ScheduleToClose timeout, giving up retrying`.

DO (learner):

```bash
curl -s "localhost:4546/charges?reference=delivery-order-3203"
```

**Four charges**, all `"refunded":false`, made at about 0, 7, 16, and 29 seconds. Each attempt timed out at 5 seconds, after the processor had already taken the
money, and the next attempt asked again. No attempt could ever succeed, so the booking failed too:
four charges and no delivery.

DO (learner): in `temporal workflow show --workflow-id delivery-order-3203 --detailed`, the last event
(`WorkflowExecutionFailed`) has this cause chain: a `TimeoutFailure` of type `TIMEOUT_TYPE_SCHEDULE_TO_CLOSE` ("Not enough time ..."),
whose cause is a `TimeoutFailure` of type `TIMEOUT_TYPE_START_TO_CLOSE` ("activity StartToClose
timeout"): the last attempt's own timeout.

ASK: "Whose fault is the extra charges: Temporal's, the processor's, or our Activity's?"

STOP

SAY: Our Activity's. Temporal did what at-least-once promises; the processor did what it was
asked, four times. An Activity that may be retried must be safe to repeat, and `chargeCard`
isn't. Lesson 3.3 fixes that. It's also the complaint Finance will send next: "A customer was
charged four times for one parcel."

DO (learner): `curl -s -X POST "localhost:4546/mode?set=normal"`.

## Wrap-up

Compare `app/src/` with `checkpoints/after-3-2/` and check the payment mode is `normal`, both
silently: fix any difference before the wrap-up, and don't report a match.

Update `PROGRESS.md` (check off 3.2 with today's date).

SAY (under 80 words): start-to-close limits one attempt, schedule-to-close limits all of them, and
`retryState` says why retrying stopped; Workflow timeouts run no code, so they're a last resort. A
timed-out attempt can still have done its work. Next, lesson 3.3: making the charge safe to
repeat. Say "start lesson 3.3".

STOP
