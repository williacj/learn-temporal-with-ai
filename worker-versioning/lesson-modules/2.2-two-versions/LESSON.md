# Lesson 2.2: Two Versions at Once

**Covers (Worker Versioning):** Running two versions side by side, rolling out an incompatible
change by switching the Current Version, PINNED and AUTO_UPGRADE Workflows during a rollout,
versioning overrides, instant rollback, drainage, and retiring an old version
**Time:** about 15 minutes
**Starts from:** `checkpoints/after-2-1/`; dev server, courier service and Worker v1 running;
Current Version `pigeon-booking:v1`. **Ends at:** `checkpoints/after-2-2/`; Worker v2 running and
Current; v1 drained and its Worker stopped; every 22xx booking Completed.

## Learning goals

By the end the learner can:
- Roll out an incompatible change as a new version without breaking bookings in flight.
- Explain, from what they saw, why a PINNED booking survived the rollout and an AUTO_UPGRADE one
  didn't.
- Give one Workflow an override with `temporal workflow update-options`, and read it in
  `describe`.
- Roll back with one command, and decide when an old version's Workers can be stopped.

---

## Step 0: State check (instructor)

Compare `app/src/` with `checkpoints/after-2-1/`. Check that Worker v1 is running (`temporal worker list` shows a `Running`
row with `Deployment pigeon-booking@v1`) and Current: `temporal worker deployment describe --name
pigeon-booking` shows `CurrentVersionBuildID v1`.
Report the state check in one line in your first message.

If the dev server was restarted since lesson 2.1, the Current Version is gone (the running Worker
registers v1 again by itself within seconds): run `temporal worker deployment set-current-version
--deployment-name pigeon-booking --build-id v1 -y`. If Worker v1 isn't running and `app/src/` still
matches `checkpoints/after-2-1/`, start it with `npm run worker -- v1`. If the code has changed
since, don't restart v1 from it (see `AGENTS.md`); copy `checkpoints/after-2-1/` in first, with
their permission.

## Step 1: The request

SAY: Support's request from lesson 1.2 is now scheduled: text a tracking link the moment a parcel
is booked, a new Activity before `writeReceipt`. In 1.2 they saw why an ordinary deploy would break
bookings in their wait. Now there is a better way: build v2 runs next to v1.

ASK: "Worker v1 is Current. If a Worker running the new code joins the same Task Queue as build
v2, what happens to a booking that's in its wait on v1?"

STOP

(Nothing. It's pinned to v1, and new bookings still go to v1 too, because only the Current Version
gets new work. Nothing reaches v2 until they say so.)

## Step 2: Write build v2

Two turns: the code first, then the test.

DO:
1. `shared.ts`, after `ReceiptRequest`:

```typescript
// Added in Worker Versioning lesson 2.2 (Support's request).
export interface TrackingRequest {
  workflowId: string;
  customer: string;
  zone: string;
}
```

2. `activities.ts`: add `TrackingRequest` to the type import from `./shared`, and add this
   Activity after `writeReceipt`:

```typescript
// Support's request (Worker Versioning lesson 2.2): text a tracking link as soon as a parcel is booked.
// Stands in for sending a text message. Writing a file named after the Workflow ID keeps it safe to repeat.
export async function sendTrackingLink(request: TrackingRequest): Promise<string> {
  await mkdir('texts', { recursive: true });
  const path = `texts/${request.workflowId}.txt`;
  const link = `https://track.parcel-pigeon.example/${request.workflowId}`;
  await writeFile(path, `To: ${request.customer}\nTrack your parcel: ${link}\n`);
  log.info('Tracking link sent', { link });
  return path;
}
```

3. `workflows.ts`: add `sendTrackingLink` to the list taken from `proxyActivities` (between
   `applyPromo` and `writeReceipt`), and call it in `bookDelivery` right after the promo `if`
   block, before `const confirmation = ...`:

```typescript
  await sendTrackingLink({ workflowId: workflowInfo().workflowId, customer: request.customer, zone: request.zone });
```

Then `npm run typecheck`.

STOP

DO: `workflows.test.ts` runs `bookDelivery` with mocked Activities, so add a mock for the new one
to `mocks`, after `getQuote`:

```typescript
      sendTrackingLink: sinon.stub().resolves('texts/test-1.txt'),
```

EXPECT: tell them before they run the tests. If the mock is missing, the terminal floods for a
full minute with repeated `[ERROR] ... Activity function sendTrackingLink is not registered on
this Worker` entries (the test's time skipping retries the Activity almost instantly), and then
the test fails with `Timeout of 60000ms exceeded`. Nothing is broken: Ctrl+C is fine. Add the mock
and run it again.

Then `npm test`.

STOP

Check: `6 passing`, `1 pending`. The pending one is the replay test (`- replays every saved
history without a non-determinism error`).

SAY: That skip hides something. The replay test checks today's code against saved histories, and
`histories/` is empty. If it held a v1 booking's history, it would fail on this change with
`[TMPRL1100] Nondeterminism error: Activity type of scheduled event 'writeReceipt' does not match
activity type of activity command 'sendTrackingLink'`. (Only if `PROGRESS.md` says they took 102
here: that's the test from 102's lesson 4.2.)

ASK: "Which booking's history would make that test fail: one started on v1, or one started on v2?"

STOP

(One started on v1: its history has `writeReceipt` where v2's code asks for `sendTrackingLink`. So
v1 bookings must stay on v1 code, and Worker Versioning is what keeps them there.)

## Step 3: Start Worker v2

DO (learner): in a new terminal, in `app/`:

```bash
npm run worker -- v2
```

Have them compare its startup line with Worker v1's: `pigeon-booking:v2`, and a different `code`
fingerprint. Both Workers now poll `parcel-pigeon`.

ASK: "Start booking 2201 now. Which Worker's terminal will log it?"

STOP

DO (learner):

```bash
temporal workflow start --type bookDelivery --task-queue parcel-pigeon --workflow-id delivery-order-2201 --input '{"customer":"Dee","zone":"harbor"}'
```

Worker v1 logs it; Worker v2 stays silent. `temporal worker deployment describe --name
pigeon-booking` lists both versions under `Version Summaries`, with `CurrentVersionBuildID v1`.

ASK: "Which terminal logged 2201? And what does `temporal worker deployment describe --name
pigeon-booking` say is Current?"

STOP

## Step 4: Overrides

SAY (no command yet): a Workflow's code declares its behavior (PINNED for bookings), but anyone
operating the system can put an **override** on a single Workflow, with
`temporal workflow update-options`. `describe` then shows both: `Behavior` (what the code
declared) and `OverrideBehavior` (what's actually in effect). In the rollout, one booking will get
an AUTO_UPGRADE override, so they can watch both behaviors side by side. The override goes on a
fresh booking started right before the switch, because one started now would finish its 1-minute
wait first. (State this plainly; don't phrase it as a question, or it reads as a task.)

ASK: "From lesson 1.2: what will an AUTO_UPGRADE booking do when v2 becomes Current?"

STOP

(Move to v2 at its next Workflow Task, here when its Timer fires.)

## Step 5: The rollout (REQUIRED)

ASK: "In one reply, predict the end of each of three bookings: where it finishes, and whether a
tracking text gets written:
- 2202, PINNED, started on v1 just before the switch;
- 2203, started on v1 just before the switch, then overridden to AUTO_UPGRADE;
- 2204, started just after v2 becomes Current."

STOP

EXPECT: tell them before they run it. About a minute after the block, Worker v2 prints a long,
coloured `WARN` line from the SDK core: `temporalio_sdk_core::worker::workflow`, `Failing workflow
task`, and inside it `[TMPRL1100] Nondeterminism error: Activity type of scheduled event
'writeReceipt' does not match activity type of activity command 'sendTrackingLink'`. It is not one
of the app's one-line logs, and it prints once, not on every retry.

DO (learner): paste the whole block at once (it takes about a second):

```bash
temporal workflow start --type bookDelivery --task-queue parcel-pigeon --workflow-id delivery-order-2202 --input '{"customer":"Eve","zone":"midtown"}'
temporal workflow start --type bookDelivery --task-queue parcel-pigeon --workflow-id delivery-order-2203 --input '{"customer":"Fay","zone":"harbor"}'
temporal workflow update-options --workflow-id delivery-order-2203 --versioning-override-behavior auto_upgrade
temporal worker deployment set-current-version --deployment-name pigeon-booking --build-id v2 -y
temporal workflow start --type bookDelivery --task-queue parcel-pigeon --workflow-id delivery-order-2204 --input '{"customer":"Gus","zone":"uplands"}'
```

`update-options` answers `Update workflow options succeeded`; `set-current-version -y` prints only
`Successfully set the current worker deployment version`. Right away, Worker v1 logs the starts of
2202 and 2203, and Worker v2 logs 2204, including `Tracking link sent`.

While they wait, DO (learner): `temporal workflow describe --workflow-id delivery-order-2203`.

ASK: "In 2203's `Versioning Info:`, what are `Behavior`, `OverrideBehavior` and `BuildId`?"

STOP

(`Behavior Pinned` (what its code declared), `OverrideBehavior AutoUpgrade` (what's in effect),
still on `BuildId v1`.)

DO (learner), once a minute has passed since the block: `temporal workflow list`, `ls texts/`,
and `temporal workflow describe --workflow-id delivery-order-2203` again.

ASK: "Which bookings are Completed, which texts exist, and what's new in 2203's `describe`?"

STOP

Expected:
- 2202: **Completed**, follow-up logged by Worker v1, no text (v1 has no tracking link).
- 2204: **Completed** on v2, with `texts/delivery-order-2204.txt`.
- 2203: still **Running**. Worker v2 printed the `WARN` above. `describe` now also shows
  `TransitionVersionBuildId v2`: it was moving to v2 and failed there.
- 2201 Completed on v1 as well.

Compare with their predictions, warmly, in a sentence or two. Then ASK: "2202 and 2203 started on
v1 at the same moment, with the same code. What made the difference?"

STOP

## Step 6: Why

SAY (confirm what's right in their answer first): 2202 was PINNED, so it
stayed on v1 and replayed v1's history on v1's code. 2203's override made it AUTO_UPGRADE: when its
Timer fired, its next Workflow Task went to the Current Version, v2, and v2's code asks for
`sendTrackingLink` where 2203's history says `writeReceipt`. The non-determinism error leaves it
Running, retrying the Workflow Task.

ASK: "So what does an AUTO_UPGRADE Workflow need from every new version that a PINNED one
doesn't?"

STOP

(Changes that are safe to replay its existing history: patching, or changes that don't alter its
steps. PINNED Workflows need neither.)

## Step 7: Instant rollback

ASK: "What happens to 2203 if v1 becomes Current again?"

STOP

DO (learner):

```bash
temporal worker deployment set-current-version --deployment-name pigeon-booking --build-id v1 -y
```

EXPECT: 2203 may not recover at once. The rollback takes effect when the Temporal Service retries
its failed Workflow Task, and those retries come further apart after each failure. Anything from
a few seconds to a few minutes is normal; it is not a failure.

While they wait, SAY: a rollback is one command and no redeploy: Worker v2 keeps running, it just
gets no new bookings. The cost: every booking started now goes to v1, with no tracking text, until
v2 is Current again.

DO (learner): check every 20 seconds or so:

```bash
npm run status -- delivery-order-2203
```

REQUIRED gate: wait for `Status: COMPLETED` (Worker v1 logs its follow-up and `Booking
complete`). Don't switch to v2 before that: 2203 would go back to v2 and fail again.
(`temporal workflow describe` shows no status for a running Workflow in this CLI version; that's
why this uses `npm run status`.)

STOP

Once 2203 is Completed, DO (learner):

```bash
temporal worker deployment set-current-version --deployment-name pigeon-booking --build-id v2 -y
```

SAY: In real life the team would roll back first and then ask why; here the "why" is already
known (2203 was AUTO_UPGRADE on an incompatible change), so v2 goes back out.

STOP

## Step 8: Drainage and retiring v1

SAY: v1 is no longer Current, but PINNED Workflows may still be running on it, and they need
Worker v1 to finish. The Temporal Service tracks this as the version's **drainage status**:
`draining` while it still has open pinned Workflows, `drained` once it has none.

DO (learner):

```bash
temporal worker deployment describe-version --deployment-name pigeon-booking --build-id v1
```

Before they run it, ASK: "Every v1 booking has finished. Will `describe-version` say `drained`
straight away?"

STOP

Right after a switch it shows `Status draining` and `DrainageStatus draining`, with
`DrainageLastChangedTime` and `DrainageLastCheckedTime`, even though no v1 booking is open: the
server rechecks on a schedule, after a short grace period. Here it turns `drained` within about 15
seconds of the switch; if they waited longer than that, it may already say `drained`, and either
answer gets a sentence on the lag. Have them run it again until it says `drained`. (On a dev
server started without `npm run server`'s settings, that takes about three minutes.)

ASK: "Once it says drained, is it safe to stop Worker v1? Is there anything a closed v1 booking
might still need a v1 Worker for?"

STOP

(Safe for running work. But a Query on a closed Workflow is answered by replaying it on a Worker
of its version, so teams that query old bookings keep the old Workers a while longer. Another
option: make Workflow types that are queried for a long time AUTO_UPGRADE, so they never need old
Workers.)

EXPECT: when a Worker stops, its own shutdown lines say `DRAINING` and then `DRAINED`. That is the
Worker finishing its own in-progress tasks, unrelated to the version's drainage status. Say so
before they stop it.

DO (learner): stop Worker v1 (Ctrl+C).

ASK: "Tell me once Worker v1's terminal is back at the prompt."

STOP

## Wrap-up

Compare `app/src/` with `checkpoints/after-2-2/`. Check `temporal workflow list` shows every 22xx
booking Completed. Running now: dev server, courier, Worker v2.

Update `PROGRESS.md`: check off 2.2 with today's date; add a line `2.2: PINNED booking = <ID>,
AUTO_UPGRADE booking = <ID>` with the IDs they actually used (2202 and 2203 unless rule 16 changed
them); note "v2 = code xxxxxxx" if they're keeping fingerprints.

SAY (under 80 words): changing the Current Version is the rollout and the rollback; PINNED
bookings finish on the code they started on, while AUTO_UPGRADE ones move and need compatible
changes. Next, lesson 2.3: a teammate's change is tried on a few bookings before anyone trusts it.
Tell them to say "start lesson 2.3".

STOP
