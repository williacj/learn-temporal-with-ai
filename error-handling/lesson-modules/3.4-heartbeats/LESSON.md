# Lesson 3.4: Heartbeats

**Covers (Crafting an Error Handling Strategy):** Activity heartbeats: reporting progress and
liveness, the heartbeat timeout, heartbeat details for resuming, throttling, seeing heartbeats
from the CLI (hands-on exercise 2, the rest)
**Time:** about 25 to 30 minutes
**Starts from:** `checkpoints/after-3-3/`; all four processes running; payment service in `normal`.
**Ends at:** `checkpoints/after-3-4/`.

## Learning goals

By the end the learner can:
- Say how long the Temporal Service takes to notice a crashed Worker, with and without a heartbeat
  timeout.
- Add heartbeats to a long Activity and resume from the last reported progress on a retry.
- Explain why a resumed Activity may repeat a little work.

---

## Step 0: State check (instructor)

Compare `app/src/` with `checkpoints/after-3-3/`. `npm test`: nine passing, one pending.
`curl -s localhost:4546/health` should report `"mode":"normal"`. Order numbers: 3401 (3402 spare),
3403, 3404.

## Step 1: Operations' request

SAY: Operations: "Stop making dispatchers phone couriers by hand." The courier service can now ask
one courier at a time to take an order: `GET /dispatch?zone=...&courier=K&order=...`, with an
answer after 2 seconds. The Activity asks couriers 1 to 5 in order and stops at the first yes.
Each zone has five couriers; today harbor's courier 5 is free, midtown's courier 3, and nobody in
uplands.

ASK: "How long will a harbor dispatch take?"

STOP

(About 10 seconds: couriers 1 to 4 decline, 2 seconds each, and courier 5 accepts after another
2.)

DO: in `app/src/shared.ts`, before `BookingResult`:

```typescript
// Find a courier for this order in this zone.
export interface DispatchRequest {
  reference: string; // the order's Workflow ID
  zone: string;
}

// The courier who took the order.
export interface Dispatch {
  courier: number;
}
```

## Step 2: The dispatch Activity

DO: in `app/src/activities.ts`, add `Dispatch` and `DispatchRequest` to the type import, and add
after `chargeCard`:

```typescript
// Asks the zone's couriers one at a time until one takes the order. Each ask takes a couple of seconds.
const COURIERS = 5;

export async function dispatchCourier(request: DispatchRequest): Promise<Dispatch> {
  for (let courier = 1; courier <= COURIERS; courier++) {
    log.info('Asking courier', { courier });
    const params = new URLSearchParams({ zone: request.zone, courier: String(courier), order: request.reference });
    const response = await fetch(`${COURIER_URL}/dispatch?${params}`);
    if (!response.ok) {
      throw new Error(`Courier service returned HTTP ${response.status}`);
    }
    const answer = (await response.json()) as { accepted: boolean };
    if (answer.accepted) {
      log.info('Courier accepted', { courier });
      return { courier };
    }
  }
  // Asking the same couriers again would get the same answers, whoever is calling.
  throw ApplicationFailure.create({
    type: 'NoCourierAvailable',
    message: `No courier is free in ${request.zone}`,
    nonRetryable: true,
  });
}
```

ASK: "This one marks its failure `nonRetryable` in the Activity, the style 3.1 moved *away* from
for the charge. Why is it right here?"

STOP

(The Activity owns the courier list. Asking the same five couriers again gives the same answer for
every caller, so no caller would want a retry.)

## Step 3: The Workflow calls it

DO: in `app/src/workflows.ts`, add a third `proxyActivities` call after the charge's:

```typescript
// Finding a courier can take a while: up to five couriers, a couple of seconds each.
const { dispatchCourier } = proxyActivities<typeof activities>({
  startToCloseTimeout: '30 seconds',
  retry: {
    initialInterval: '1 second',
    backoffCoefficient: 2,
    maximumInterval: '10 seconds',
  },
});
```

and in `bookDelivery`, right after the `Payment taken` log line:

```typescript
  const { courier } = await dispatchCourier({ reference: workflowInfo().workflowId, zone: quote.zone });
  log.info('Courier assigned', { courier });
```

DO: in `app/src/workflows.test.ts`, the first test's `mocks` gain
`dispatchCourier: sinon.stub().resolves({ courier: 5 }),`.

DO (learner): `npm run typecheck`, `npm test` (nine passing, one pending), restart the Worker.

## Step 4: Crash 1 (REQUIRED)

SAY: Workers crash: power cuts, out-of-memory kills, a deploy that stops machines. Simulate one
with `kill -9`, which ends a process with no chance to say anything. (Ctrl+C isn't a crash: the
Worker shuts down politely and lets a running Activity finish first.) Ask if they're ready to set
the trap.

STOP

EXPECT (before the trap): when killed, the Worker's terminal just returns to the prompt, with
nothing printed. The courier service logs `caller hung up while asking courier N about
delivery-order-3401; nothing held`.

DO (learner): set the trap first. Find the process ID in the Worker's start line (`process ID
<number>`). In a spare terminal, type `kill -9 <that number>` and **don't press Enter yet**.
Then, in another terminal:

```bash
npm run client -- Ada harbor 3401
```

As soon as the Worker logs `Asking courier (courier=2)` (any `Asking courier` line will do; there
are about 8 seconds of them), press Enter in the spare terminal. Then start the Worker again at
once with `npm run worker`.

If dispatch finished before the kill (`Courier accepted`), say so plainly and repeat with 3402.

ASK: "The Worker is back. Predict: when does dispatch carry on, and starting from which courier?"

STOP

DO (learner), while they wait:
`temporal workflow describe --workflow-id delivery-order-3401`. The pending Activity:
`Type dispatchCourier`, `State Started`, `Attempt 1`, and `LastWorkerIdentity` naming the dead
process. The Service still believes the old Worker is running it.

SAY: Nothing happens until the 30-second start-to-close runs out: that's the only way the Service
learns the attempt is dead. The new attempt comes 31 seconds after the first one started (30
seconds, then the 1-second retry wait), and it starts again from courier 1. The courier log shows couriers asked twice. The booking then completes.

ASK: "Two things went badly there. What are they?"

STOP

(It took 30 seconds to notice the crash, and the work already done, couriers 1 and 2, was done
again. A longer start-to-close makes the first worse; a shorter one would cut off a healthy
dispatch.)

## Step 5: Heartbeats

SAY: A **heartbeat** is a call an Activity makes while it runs: "still alive, and here's how far
I've got." With a **heartbeat timeout**, the Service declares the attempt dead if no heartbeat
arrives within that time, so a crash is noticed in seconds. A heartbeat can carry **details**,
and the next attempt can read the last recorded ones as `activityInfo().heartbeatDetails`, to
resume instead of starting over.

DO: in `app/src/activities.ts`, add `heartbeat` to the import from `@temporalio/activity`. In
`dispatchCourier`, replace the loop's first line,
`for (let courier = 1; courier <= COURIERS; courier++) {`, with a start point read from the last
heartbeat (the loop's body stays):

```typescript
  // On a retry, carry on from the last progress this Activity reported, instead of from courier 1.
  const progress = activityInfo().heartbeatDetails as { nextCourier: number } | undefined;
  const first = progress?.nextCourier ?? 1;
  if (first > 1) {
    log.info('Resuming dispatch', { nextCourier: first });
  }
  for (let courier = first; courier <= COURIERS; courier++) {
```

and after the `if (answer.accepted) { ... }` block, still inside the loop:

```typescript
    // "I'm alive, and this courier said no": the next attempt can start at the next courier.
    heartbeat({ nextCourier: courier + 1 });
```

DO: in `app/src/workflows.ts`, in the dispatch options, after `startToCloseTimeout`:

```typescript
  // No heartbeat for 5 seconds means the Worker is gone: retry now, not when the 30 seconds are up.
  heartbeatTimeout: '5 seconds',
```

SAY: The heartbeat goes after a *declined* answer only. If it came after an acceptance too, a crash
right then would resume at courier 6, find nobody, and fail a booking that had a courier.

DO (learner): `npm run typecheck`, `npm test`, restart the Worker (note its new process ID).

## Step 6: Crash 2

ASK: "Same trap, booking 3403. Predict: how soon does dispatch carry on, and from which courier?"

STOP

DO (learner): pre-type `kill -9 <new process ID>`, run `npm run client -- Ada harbor 3403`, press
Enter on an `Asking courier` line, restart the Worker at once.

Expect the new attempt 4 to 5 seconds after the kill, logging `Resuming dispatch
(nextCourier=N)`, where N is the courier being asked at the kill or the one before it. A slow Worker restart only pushes that later. The booking completes.

ASK: "Check the courier service's log. Was any courier asked twice? Why might one be?"

STOP

SAY: Maybe one. The SDK doesn't send every heartbeat at once: it **throttles** them to at most one
per 80% of the heartbeat timeout (4 seconds here), sending the latest details when the interval is
up. So the newest progress may not have reached the Service when the process died, and the retry
starts a courier early. Heartbeats narrow the repeated work; they don't remove it. Asking a
courier twice is harmless; at least once, again.

## Step 7: Seeing heartbeats

ASK: "Next you'll look at a running dispatch's heartbeat from the CLI. If you catch it while
courier 4 is being asked, what `nextCourier` will the details show?"

STOP

(They'll likely say 4. Don't correct yet; the run shows it.)

DO (learner): pre-type `temporal workflow describe --workflow-id delivery-order-3404` in the spare
terminal, run `npm run client -- Ada harbor 3404`, and press Enter a second after `Asking
courier (courier=3)` or `(courier=4)` appears (right at that moment, the details may not be
recorded yet).

The pending Activity shows `LastHeartbeatTime` and `LastHeartbeatDetails`, such as
`[{"nextCourier":3}]` while courier 4 is being asked. That `3` came from courier 2's "no". The
heartbeat from courier 3's "no" (`nextCourier: 4`) is still held back by the throttle from Step 6.
The booking completes normally.

NO BROWSER: that `describe` is the CLI path. With a browser, the Workflow's page in the Web UI at
http://localhost:8233 lists the same under Pending Activities while dispatch runs.

SAY (no run): without a heartbeat timeout, an Activity's heartbeats still record details, but the
SDK throttles them to every 30 seconds, and a crash is only noticed at start-to-close. So set a
heartbeat timeout on any Activity that heartbeats. Lesson 4.2 shows the other thing heartbeats
carry: cancellation.

## Wrap-up

Compare `app/src/` with `checkpoints/after-3-4/` silently: fix any difference before the wrap-up,
and don't report a match.

Update `PROGRESS.md` (check off 3.4 with today's date).

SAY (under 80 words): without heartbeats, a crashed attempt is noticed only at start-to-close and
starts over; with a heartbeat timeout it's noticed in seconds and resumes from its last recorded
details, maybe repeating a little. Next, Part 4: lesson 4.1, undoing a booking's steps when it
can't finish. Say "start lesson 4.1".

STOP
