# Lesson 2.3: Test, Ramp, and Rescue

**Covers (Worker Versioning):** Testing a version before it gets traffic, a Ramping Version,
spotting a bad version, rolling back a ramp, moving running Workflows to another version in an
emergency, fixing forward, and AUTO_UPGRADE working on a compatible change
**Time:** about 30 minutes
**Starts from:** `checkpoints/after-2-2/`; dev server, courier service and Worker v2 running;
Current Version `pigeon-booking:v2`. **Ends at:** `checkpoints/after-2-3/` (the finished app);
build v4 running and Current; Workers v3 and v2 stopped after each was drained; every 23xx booking
Completed.

## Learning goals

By the end the learner can:
- Send one trial booking to a version that gets no traffic, to test it before a rollout.
- Ramp a version to a percentage of new Workflows, and say how bookings are assigned.
- Undo a ramp, and move Workflows that are already stuck on a bad version.
- Explain why moving a running Workflow to another version was safe here and broke things in 2.2.

---

## Step 0: State check (instructor)

Compare `app/src/` with `checkpoints/after-2-2/`. Check that Worker v2 is running and Current, and
Worker v1 is stopped: `temporal worker list` shows a `Running` row for `pigeon-booking@v2` and
none for `@v1` (a recently stopped Worker may still show as `ShuttingDown`), and `temporal worker
deployment describe --name pigeon-booking` shows `CurrentVersionBuildID v2`. At most four processes run in this lesson: server, courier, and two
Workers. Read `PROGRESS.md` for the ID of lesson 2.2's AUTO_UPGRADE booking (Step 10 refers to
it). Report the state check in one line in your first message.

If the dev server was restarted since lesson 2.2, the Current Version is gone (the running Worker
v2 registers again within seconds): run `temporal worker deployment set-current-version
--deployment-name pigeon-booking --build-id v2 -y`. If Worker v2 isn't running and `app/src/`
matches `checkpoints/after-2-2/`, start it with `npm run worker -- v2`.

Worker v2 must keep running through this lesson, after `app/src/` changes in Step 1. If it stops
after that, don't restart it from `app/src/` (it would run v3's code as v2). Instead, copy the
`app/` folder to a spare folder, copy `checkpoints/after-2-2/` over its `src/`, and start
`npm run worker -- v2` there.

## Step 1: A teammate's change

SAY: A teammate has written the next feature: tracking links that open the page of the dispatch
hub the parcel leaves from. Their change is only in `activities.ts`, and it is in
`checkpoints/start-2-3/activities.ts`.

ASK: "May I copy the teammate's `activities.ts` over yours? It replaces `sendTrackingLink`; the
rest of the file stays the same." (In **You drive** mode they can copy it themselves.)

STOP

DO: copy `checkpoints/start-2-3/activities.ts` to `app/src/activities.ts`. Read the new
`ZONE_HUBS` table and `sendTrackingLink` together. Don't point at anything wrong in it; let them
review it as they would a teammate's pull request. Run `npm run typecheck` and `npm test`
yourself, quietly, and mention only the result (`6 passing`, `1 pending`: no test covers this
yet).

DO (learner): in a new terminal, in `app/`, start the new build next to v2:

```bash
npm run worker -- v3
```

ASK: "Paste Worker v3's startup line. Will it get any bookings yet?"

STOP

(Its fingerprint differs from v2's. No bookings: v3 is neither Current nor Ramping.)

## Step 2: Try it before anyone else does

SAY: Before any customer's booking goes to v3, the team wants to see it work. A Workflow can be
started with a **versioning override** that pins it to a specific version, whatever is Current.
The SDK supports that at start time (`versioningOverride`). The `try` script is already in
`package.json`, and the finished file is in the checkpoint.

DO: copy `checkpoints/after-2-3/try-build.ts` to `app/src/try-build.ts` (in **You drive** mode
they copy it). It is an ordinary client, like `client.ts`, that doesn't wait for the result. Read
only its `client.workflow.start(...)` call together; the new part is the last option:

```typescript
  const handle = await client.workflow.start(bookDelivery, {
    taskQueue: TASK_QUEUE,
    workflowId: `trial-${buildId}-${zone}-${Date.now()}`,
    args: [{ customer: 'Trial', zone }],
    // Pin this one booking to the version under test, whatever the Current Version is.
    versioningOverride: { pinnedTo: { deploymentName: DEPLOYMENT_NAME, buildId } },
  });
```

Run `npm run typecheck`.

ASK: "v2 is Current. If you run `npm run try -- v3 harbor`, which Worker will log the trial?"

STOP

DO (learner):

```bash
npm run try -- v3 harbor
```

It returns at once: `Started trial-v3-harbor-<number> on pigeon-booking:v3. Watch Worker v3's
terminal.` In the same second Worker v3 logs `Tracking link sent
(link=https://track.parcel-pigeon.example/hubs/pier-7/trial-v3-harbor-...)`. Worker v2 logs
nothing. (`describe` on the trial shows `OverrideBehavior Pinned` and
`OverridePinnedVersionBuildId v3`.)

## Step 3: Ramp it

SAY: The trial passed for harbor, and the team is satisfied. (Hold that thought.) Operations wants v3 on real bookings, but not all of them yet. A **Ramping Version** gets a
percentage of new Workflows; the rest still go to the Current Version. Which version a new
Workflow gets is decided from its Workflow ID, so the same ID always lands on the same side at a
given percentage. AUTO_UPGRADE Workflows follow the ramp in the same way, which is how a fleet of
long-running Workflows upgrades gradually.

DO (learner):

```bash
temporal worker deployment set-ramping-version --deployment-name pigeon-booking --build-id v3 --percentage 50 -y
temporal worker deployment describe --name pigeon-booking
```

`Successfully set the ramping worker deployment version`; `describe` now has
`RampingVersionBuildID v3` and `RampingVersionPercentage 50` next to the Current fields.

ASK: "Four bookings are about to start at 50%. How many will go to v3?"

STOP

EXPECT (don't say which booking or why): one Worker may start logging the same `WARN` line again
and again after this block. Tell them to leave everything running and tell you what they see.

DO (learner): paste the block:

```bash
temporal workflow start --type bookDelivery --task-queue parcel-pigeon --workflow-id delivery-order-2308 --input '{"customer":"Hal","zone":"harbor"}'
temporal workflow start --type bookDelivery --task-queue parcel-pigeon --workflow-id delivery-order-2309 --input '{"customer":"Ida","zone":"uplands"}'
temporal workflow start --type bookDelivery --task-queue parcel-pigeon --workflow-id delivery-order-2310 --input '{"customer":"Jon","zone":"midtown"}'
temporal workflow start --type bookDelivery --task-queue parcel-pigeon --workflow-id delivery-order-2311 --input '{"customer":"Kim","zone":"uplands"}'
```

Expected split: 2308 and 2309 to v3, 2310 and 2311 to v2, two of four. Check each with
`temporal workflow describe` (`BuildId` in `Versioning Info:`) and the Worker terminals rather
than trusting that. (If some IDs were used up and replaced, the split will differ; see
`AGENTS.md` rule 16.) Not "every other one": 50% is a share over many Workflows, chosen by ID.
2308's 1-minute wait starts now; the rest of this lesson works whether or not it is still
waiting by Step 6.

STOP

## Step 4: Something's wrong

(Instructor note: Worker v3's terminal fills with repeated lines for the uplands booking on v3
(2309): `WARN [delivery-order-2309] Activity failed (error=Cannot read properties of undefined
(reading 'slug') durationMs=0)`, retried at growing intervals up to every 10 seconds (the Retry
Policy in `workflows.ts`), with no end. The uplands booking on v2 (2311) is fine: v2 has no hub
table.)

DO (learner), REQUIRED even if they already spotted the bug in the log (this is how to diagnose a
stuck booking from the CLI):

```bash
temporal workflow describe --workflow-id delivery-order-2309
```

Under `Pending Activities`: `sendTrackingLink`, an `Attempt` that keeps rising, and a
`LastFailure` whose JSON includes `"type":"TypeError"`.

ASK: "What's the bug? And Operations wants v3 stopped from getting more bookings, right now:
what's the fastest lever?"

STOP

(`ZONE_HUBS` has no `uplands` entry, so `hub` is `undefined`. The trial only tried harbor. The
lever: take away the ramp, one command, no redeploy.)

## Step 5: Roll back the ramp

DO (learner):

```bash
temporal worker deployment set-ramping-version --deployment-name pigeon-booking --delete -y
```

(Instructor note: use exactly this form. Adding `--build-id v3` to it only sets the ramp to 0%,
and v3 never drains.) `temporal worker deployment describe --name pigeon-booking` no longer shows
`RampingVersionBuildID` or `RampingVersionPercentage`. Two `Ramping...ChangedTime` lines stay; they
only record when the ramp last changed.

ASK: "Does that fix 2309?"

STOP

(No. The ramp only decides where *new* bookings go. 2309 is pinned to v3 and keeps failing there:
check `describe` again; the attempt count is still rising.)

## Step 6: Move the stuck bookings

SAY: Workflows already on a bad version can be moved with an override, in bulk, by a query.
First see what would move:

DO (learner):

```bash
temporal workflow list --query 'TemporalWorkerDeploymentVersion="pigeon-booking:v3" AND ExecutionStatus="Running"'
```

Always 2309. 2308 too only if it is still in its wait; if a minute has passed since the ramp
block, it has already completed on v3 with its harbor hub link, which is fine (the bug is only in
uplands). The trial is listed only if it is still in its wait. Go by what their list shows, not
by this script.

ASK: "Which bookings does it list? And before you move them: once they're on v2, what will Worker
v2 log for 2309, and what will its tracking link look like?"

STOP

DO (learner):

```bash
temporal workflow update-options --query 'TemporalWorkerDeploymentVersion="pigeon-booking:v3" AND ExecutionStatus="Running"' --versioning-override-behavior pinned --versioning-override-deployment-name pigeon-booking --versioning-override-build-id v2 --reason "v3 tracking link bug" -y
```

It confirms the batch (`-y` answers the question) and prints `Started batch for job ID: ...`.
Within a second or two, Worker v2 logs `Tracking link sent
(link=https://track.parcel-pigeon.example/delivery-order-2309)` (v2's link, with no hub) and
`Receipt written`. If 2308 was listed, it finishes its wait on v2 too.

ASK: "In lesson 2.2, moving the AUTO_UPGRADE booking from v1 to v2 broke it. Why is moving 2309
from v3 to v2 safe?"

STOP

(v3 changed only an Activity. Its Workflow code is the same as v2's, so v2 replays 2309's history
without a disagreement; the failing Activity simply runs again, on v2's code. v1 to v2 added a
step to the Workflow. Confirm their answer in those terms, then give Step 7 in the same message.)

## Step 7: Retire v3

DO (learner): run this until it says `drained` (within about 15 seconds of the move here):

```bash
temporal worker deployment describe-version --deployment-name pigeon-booking --build-id v3
```

Moved bookings no longer count against v3, so it can say `drained` while they are still in their
wait on v2. (Their override stays on them until someone clears it with
`--versioning-override-behavior unspecified`; here they simply finish.) Then: stop Worker v3 (Ctrl+C; its shutdown lines say `DRAINING`/`DRAINED` about the
Worker itself, as in lesson 2.2).

ASK: "Tell me when it says `drained` and Worker v3 has stopped."

STOP

## Step 8: Fix forward with a test

SAY: The trial missed the bug because it tried one zone. A test can try every zone the courier
serves: the courier's `GET /zones` lists them.

DO: in `activities.test.ts`, add `sendTrackingLink` to the import from `./activities`, add
`import { COURIER_URL } from './config';`, and at the end of the file:

```typescript
// Worker Versioning lesson 2.3: every zone the courier delivers to needs a hub for its tracking link.
describe('sendTrackingLink', () => {
  it('builds a hub tracking link for every zone the courier serves', async () => {
    const response = await fetch(`${COURIER_URL}/zones`);
    const { zones } = (await response.json()) as { zones: string[] };
    for (const zone of zones) {
      const workflowId = `test-tracking-${zone}`;
      const env = newEnv();
      const path = await env.run(sendTrackingLink, { workflowId, customer: 'Ada', zone });
      const text = await readFile(path, 'utf8');
      assert.match(text, /https:\/\/track\.parcel-pigeon\.example\/hubs\/[a-z0-9-]+\//);
      await rm(path, { force: true });
    }
  });
});
```

Also update the file's first comment line to say the `sendTrackingLink` test calls the courier
too. ASK them to predict, then run `npm test` (courier running).

EXPECT: `6 passing`, `1 pending`, `1 failing`, with `TypeError: Cannot read properties of undefined
(reading 'slug')` in `sendTrackingLink`.

STOP

DO: in `activities.ts`, add the missing hub to `ZONE_HUBS`:

```typescript
  uplands: { slug: 'ridge-road', name: 'Ridge Road' },
```

ASK: "Run `npm test` again. What does it say now?"

STOP

(`7 passing`, `1 pending`. This code is build v4.)

## Step 9: Try v4

DO (learner): in the terminal where Worker v3 ran:

```bash
npm run worker -- v4
```

ASK: "Will an uplands booking work on v4? Try it."

STOP

Expected: `npm run try -- v4 uplands`, and Worker v4 logs `Tracking link sent
(link=https://track.parcel-pigeon.example/hubs/ridge-road/trial-v4-uplands-...)` within a second.
Compare with their prediction in a sentence, then go on to Step 10 in the same message.

(Instructor note: if they look at `temporal worker deployment describe --name pigeon-booking`
now, v4 may show `DrainageStatus draining` although it was never Current, while the pinned trial
runs on it. It means "has open pinned Workflows", nothing worse.)

## Step 10: Promote v4, and AUTO_UPGRADE done right (REQUIRED)

SAY: One more experiment like lesson 2.2's AUTO_UPGRADE booking (its ID is in `PROGRESS.md`), now
with v4. Booking 2305 will start on v2 (Current), get an AUTO_UPGRADE override, and then v4
becomes Current while it waits.

ASK: "In 2.2, the same move broke that booking. Predict what happens to 2305."

STOP

DO (learner): paste the block:

```bash
temporal workflow start --type bookDelivery --task-queue parcel-pigeon --workflow-id delivery-order-2305 --input '{"customer":"Lou","zone":"uplands"}'
temporal workflow update-options --workflow-id delivery-order-2305 --versioning-override-behavior auto_upgrade
temporal worker deployment set-current-version --deployment-name pigeon-booking --build-id v4 -y
```

Worker v2 logs 2305's start, with v2's tracking link. About a minute later Worker v4 logs its
`Follow-up sent` and `Booking complete`; no `Failing workflow task` anywhere.
`temporal workflow describe --workflow-id delivery-order-2305` shows `BuildId v4` and
`OverrideBehavior AutoUpgrade`, and a `Results:` block with `Status COMPLETED`.

ASK: "About a minute after the block: what did Worker v4 log for 2305, and what does
`temporal workflow describe --workflow-id delivery-order-2305` show?"

STOP

SAY: Same move as in 2.2, different outcome: v4's Workflow code is the same as v2's, so it can
replay 2305's history. AUTO_UPGRADE works when every new version keeps the Workflow's steps
compatible. Then Step 11 in the same message.

## Step 11: Retire v2

Check it yourself first (instructor): `temporal worker deployment describe-version
--deployment-name pigeon-booking --build-id v2` should say `drained` (it usually does within
seconds of the switch, even while 2305 waits: an AUTO_UPGRADE Workflow doesn't hold a version).
If it does, say so in one line and have them stop Worker v2 (Ctrl+C); if not, wait and check
again first.

ASK: "Tell me when Worker v2 has stopped."

STOP

## Wrap-up

Compare `app/src/` with `checkpoints/after-2-3/`. Check `temporal workflow list` shows every 23xx
booking (and the trials) Completed. Running now: dev server, courier, Worker v4.

Update `PROGRESS.md` (check off 2.3 with today's date).

SAY (under 80 words, one line on what they learned, not a step-by-step recap): trials, ramps and
overrides let them test a version, expose it gradually, and rescue bookings when it goes wrong.
Next, lesson 3.1: choosing between PINNED and AUTO_UPGRADE, and a self-check. Tell them to say
"start lesson 3.1".

STOP
