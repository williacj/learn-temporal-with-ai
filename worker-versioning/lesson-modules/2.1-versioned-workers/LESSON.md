# Lesson 2.1: Versioned Workers

**Covers (Worker Versioning):** Configuring a Worker with a deployment name, a Build ID and a
default versioning behavior; a versioning behavior per Workflow; what happens with no Current
Version; setting the Current Version; inspecting deployments, versions and Workflows
**Time:** about 20 minutes
**Starts from:** `app/src/` as shipped; dev server (`npm run server`), courier service, and the
unversioned Worker running. **Ends at:** `checkpoints/after-2-1/`; Worker v1 running (the
unversioned Worker stopped), Current Version `pigeon-booking:v1`, bookings 2101 and 2102
completed on v1.

## Learning goals

By the end the learner can:
- Turn on Worker Versioning for a Worker, and say why TypeScript insists on a default behavior.
- Declare a Workflow's versioning behavior in its own code.
- Predict what a versioned Worker does with a new Workflow before any version is Current.
- Set the Current Version, and find which version ran a Workflow.

---

## Step 0: State check (instructor)

Compare `app/src/` with the shipped start state. Check that the dev server was started with
`npm run server` (its terminal's first line starts with `Starting: temporal server start-dev`)
and that the courier and the unversioned Worker are running (`temporal worker list` shows a
`Running` row on `parcel-pigeon` with a blank `Deployment`). `temporal worker deployment list`
should print only its header row. If the learner's server is a plain `temporal server start-dev`,
everything in this lesson still works; lesson 2.2's drainage step will just be slower (see
`AGENTS.md`). Report the state check in one line in your first message.

## Step 1: What the server doesn't know

ASK: "Open `app/src/worker.ts` and look at `Worker.create(...)`. From lesson 1.2's vocabulary:
what would the Temporal Service need to know about this Worker to route bookings by version, that
it can't tell from this code today?"

STOP

(Which Worker Deployment it belongs to and which build it runs: a deployment name and a Build ID.
Today it only says which Task Queue it polls.)

## Step 2: Give the Worker a version (and break it once)

DO: in `app/src/shared.ts`, below `TASK_QUEUE`, add:

```typescript
// The Worker Deployment that every versioned booking Worker belongs to (Worker Versioning, lesson 2.1).
// Each Worker adds a Build ID, so its version reads pigeon-booking:<build ID>.
export const DEPLOYMENT_NAME = 'pigeon-booking';
```

DO: in `app/src/worker.ts`:
1. Change the import from `./shared` to `import { DEPLOYMENT_NAME, TASK_QUEUE } from './shared';`.
2. At the top of `run()`, before `const connection = ...`, read the Build ID from the command line:

```typescript
  // npm run worker -- <build ID>. A new Build ID for every change to the code.
  const buildId = process.argv[2];
  if (!buildId) {
    console.error('Usage: npm run worker -- <build ID>   (for example: npm run worker -- v1)');
    process.exit(1);
  }
```

3. In `Worker.create({...})`, after the `activities,` line, add the versioning options, without
   a default behavior for now:

```typescript
      // This Worker runs one version of the code: pigeon-booking:<build ID>.
      workerDeploymentOptions: {
        useWorkerVersioning: true,
        version: { deploymentName: DEPLOYMENT_NAME, buildId },
      },
```

ASK: "Before you run `npm run typecheck`: we've turned versioning on but said nothing about
PINNED or AUTO_UPGRADE. Will it pass?"

STOP

EXPECT: it fails with `error TS2322` and a long message ending in `Property
'defaultVersioningBehavior' is missing in type '{ useWorkerVersioning: true; version: {...}; }'
but required in type '{ useWorkerVersioning: true; defaultVersioningBehavior: VersioningBehavior; }'`.
Tell them the error is long and expected before they run it.

DO (learner): `npm run typecheck`. ASK them which property the error says is missing.

STOP

SAY: With versioning on, the TypeScript SDK requires a default behavior for every Workflow this
Worker runs. Lesson 1.2 chose PINNED for bookings. Have them add the line inside
`workerDeploymentOptions`, after `version: ...`:

```typescript
        defaultVersioningBehavior: 'PINNED',
```

ASK: "Add it and run `npm run typecheck` again. Is it clean now?"

STOP

## Step 3: Say which code is running

SAY: The provided `src/fingerprint.ts` computes a short hash of the Workflow, Activity and shared
files a Worker loaded, so the startup line can show the code next to the version. (Leave *why*
that matters for Step 10's question.)

DO: in `worker.ts`, add `import { codeFingerprint } from './fingerprint';` to the imports, and
replace the `console.log(...)` after `Worker.create` with:

```typescript
    console.log(
      `Worker polling task queue "${worker.options.taskQueue}" on ${TEMPORAL_ADDRESS} (Namespace "${TEMPORAL_NAMESPACE}") ` +
        `as version ${DEPLOYMENT_NAME}:${buildId} (code ${codeFingerprint()}). Ctrl+C to stop.`,
    );
```

Run `npm run typecheck`.

STOP

## Step 4: The Workflow declares its own behavior

SAY: The Worker's default applies to every Workflow it runs. A Workflow can also declare its
behavior in its own code, and that declaration wins over the Worker's default. Declaring it next
to the Workflow keeps the decision with the code it's about.

(Instructor note, don't read out: a Workflow declared AUTO_UPGRADE on a Worker whose default was
PINNED ran as AUTO_UPGRADE when this course was checked.)

DO: in `app/src/workflows.ts`, add `setWorkflowOptions` to the import from `@temporalio/workflow`,
and just above `export async function bookDelivery`, add:

```typescript
// A booking stays on the version of the code it started on (Worker Versioning, lesson 2.1).
setWorkflowOptions({ versioningBehavior: 'PINNED' }, bookDelivery);
```

(It can come before the function because function declarations are hoisted.) Run
`npm run typecheck`.

STOP

## Step 5: A longer wait

SAY (one sentence): the next lessons change versions while bookings wait, and 30 seconds is too
short for that, so the wait becomes 1 minute, still standing in for a day.

DO:
- `workflows.ts`: `const FOLLOW_UP_DELAY = '1 minute';`
- `workflows.test.ts`: in the `console.log` at the end of the test, change `the 30-second timer`
  to `the 1-minute timer`.

Then `npm test` (the courier must be running: `getQuote`'s tests call it).

EXPECT: one coloured `WARN` line about "Temporal Server 1.16.0 or newer is required to guarantee
that the latest heartbeat details are preserved". It comes from the test server that `npm test`
starts, appears on every run, and doesn't affect the tests.

STOP

Check: `6 passing`, `1 pending`, and the line `(the 1-minute timer took N ms)` with N well under a
second. The pending test is the replay test from 102: it skips itself because `histories/` is
empty.

## Step 6: Start Worker v1

DO (learner): stop the unversioned Worker (Ctrl+C in its terminal). In the same terminal:

```bash
npm run worker -- v1
```

(Plain `npm run worker` now prints the usage line and exits.)

ASK: "Read the startup line. Which version does it say, and what's the code fingerprint?"

STOP

Check: `Worker polling task queue "parcel-pigeon" on localhost:7233 (Namespace "default") as
version pigeon-booking:v1 (code xxxxxxx). Ctrl+C to stop.` The seven characters depend on their
exact files; that's fine. Suggest they note it in `PROGRESS.md` ("v1 = code xxxxxxx").

DO (you may run it): `temporal worker deployment describe --name pigeon-booking`. The deployment
now exists, with one row under `Version Summaries`: build `v1`, `DrainageStatus unspecified`.
There are no `CurrentVersion...` lines: nothing is Current yet.

SAY: Nobody created the deployment: the Worker registered it, and its version, the first time it
polled.

STOP

## Step 7: A booking with no Current Version (REQUIRED)

First check that only Worker v1 is running (no unversioned Worker left in another terminal).

ASK: "Worker v1 is polling `parcel-pigeon`, but no version is Current. If you start a booking now,
what happens?"

STOP

DO (learner):

```bash
temporal workflow start --type bookDelivery --task-queue parcel-pigeon --workflow-id delivery-order-2101 --input '{"customer":"Bo","zone":"harbor"}'
```

Wait five seconds, then: `temporal workflow describe --workflow-id delivery-order-2101`.

Worker v1 logs nothing. `describe` shows `HistoryLength 2` and no `Versioning Info:` block: the
first Workflow Task is waiting, and no Worker has taken it.

SAY: With no Current Version, the Temporal Service sends new Workflows to *unversioned* Workers on
the Task Queue, the kind they stopped a minute ago. There are none, so the booking waits. A
versioned Worker only gets new work once its version is chosen.

(Instructor note: if the booking *did* run, an unversioned Worker is still running somewhere; a
leftover one takes a booking at once in this state. Find it, stop it, and use that as the
explanation.)

STOP

## Step 8: Make v1 Current

ASK: "If you make v1 Current now, what happens to 2101, and how fast?"

STOP

DO (learner):

```bash
temporal worker deployment set-current-version --deployment-name pigeon-booking --build-id v1
```

EXPECT: it prints the deployment as it is now (`Worker Deployment Before Update:`) and asks
`Continue with set Current? y/N`. They type `y`. It answers `Successfully set the current worker
deployment version`. Later lessons add `-y` to skip the question.

ASK: "Look at Worker v1's terminal. What happened to 2101?"

STOP

(Within about a second, Worker v1 logged `Booking started` for 2101, then its steps up to the
1-minute wait. Making v1 Current released the waiting booking.)

## Step 9: Which version ran it?

Two turns, one command first.

DO (learner):

```bash
temporal workflow describe --workflow-id delivery-order-2101
```

It has a `Versioning Info:` block near the end (just before `Pending Activities`):
`Behavior Pinned`, `DeploymentName pigeon-booking`, `BuildId v1`. Its search attributes include
`TemporalWorkerDeploymentVersion` `"pigeon-booking:v1"`.

ASK: "Find the `Versioning Info:` block. A customer calls asking 'which code is my booking
running on?': what would you tell them for 2101?"

STOP

(Build v1 of `pigeon-booking`, pinned there. This block is the answer to that support call.)

DO (learner), the version's side and the search:

```bash
temporal worker deployment describe-version --deployment-name pigeon-booking --build-id v1
temporal workflow list --query 'TemporalWorkerDeploymentVersion="pigeon-booking:v1"'
```

- `describe-version` shows `Status current` and a Task Queues table with two rows for
  `parcel-pigeon`, one `workflow` and one `activity` (in either order). One sentence: a version
  is tied to Task Queues, and one version can serve several queues.
- The `list` query finds every Workflow on that version, by that search attribute.

NO BROWSER: these commands are the CLI path. With a browser, the Web UI at http://localhost:8233
also shows Worker Deployments and each Workflow's version (not checked when this course was
tested).

ASK: "How many Workflows did the `list` query find on v1, and which?"

STOP

(2101 only, so far.)

## Step 10: A booking from the website

DO (learner):

```bash
npm run client -- Cy midtown 2102
```

It takes about a minute now. While it waits:

ASK: "Suppose a teammate edited `workflows.ts` and then restarted Worker v1 with `npm run worker
-- v1`. What would its startup line show, and why would that be a problem?"

STOP

(The same version name with a different `code` fingerprint: a different program claiming to be
v1. Bookings pinned to v1 would replay on code they didn't start on. A code change always gets a
new Build ID.) By now the client has printed `Result: Cy, your parcel to midtown costs $11.50 and
arrives in about 45 minutes.`, and 2101 has completed too (Worker v1 logged `Booking complete`
for both).

## Wrap-up

Compare `app/src/` with `checkpoints/after-2-1/` (the fingerprint line and comments may differ in
wording; the options and behavior must match). Leave the dev server, courier and Worker v1
running.

Update `PROGRESS.md` (check off 2.1 with today's date).

SAY (under 80 words): a versioned Worker announces its deployment and Build ID, new Workflows go
only to the Current Version, and `describe` shows which version ran each Workflow. Next, lesson
2.2: Support's tracking link ships as build v2, next to v1. Tell them to say "start lesson 2.2".

STOP
